import {
  keepPreviousData, skipToken, useInfiniteQuery, useMutation, useQuery, useQueryClient,
  type InfiniteData, type QueryClient,
} from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { useMemberAction } from "@/features/account/session";
import type { Card, Listing, ListingPage } from "@/features/listings/model";
import { api } from "@/lib/api";
import { message } from "@/lib/errors";
import { showToast } from "@/ui/feedback";
import { feedKeys, hasLikes, likeKey, patchLikes, patchNoteLikes, setLiked, watchLikes, withLikes, type LikeChange, type Likes } from "./likes";
import { exploreParams, type ExploreQuery } from "./query";

type Pages = InfiniteData<ListingPage, number>;

/** Loads one page of cards for any feed, and brings each note's likes up to date everywhere else they are cached. */
export async function loadFeedPage(client: QueryClient, path: string, signal: AbortSignal): Promise<ListingPage> {
  const keepLikes = watchLikes(client);
  const page = await api<ListingPage>(path, { signal });
  const items = page.items.map(card => {
    if (!card.metrics) return card;
    const metrics = keepLikes(card.id, card.metrics);
    patchNoteLikes(client, card.id, item => withLikes(item, metrics));
    return { ...card, metrics };
  });
  return { ...page, items };
}

export const nextFeedPage = (last: ListingPage) => last.hasNext ? last.page + 1 : undefined;

/** Every loaded card once. Something published between two page requests shifts the list, which can repeat a card. */
export function feedCards(data?: Pages) {
  return [...new Map(data?.pages.flatMap(page => page.items).map(card => [card.id, card])).values()];
}

export function useExplore(query: ExploreQuery) {
  const client = useQueryClient();
  return useInfiniteQuery({
    queryKey: ["explore", query],
    queryFn: ({ pageParam, signal }) => loadFeedPage(client, "/explore?" + exploreParams(query, pageParam), signal),
    initialPageParam: 0,
    getNextPageParam: nextFeedPage,
    placeholderData: keepPreviousData,
  });
}

function loadedCard(client: QueryClient, id: string): Card | undefined {
  for (const [, data] of feedKeys.flatMap(queryKey => client.getQueriesData<Pages>({ queryKey }))) {
    for (const page of data?.pages ?? []) {
      const card = page.items.find(item => item.id === id);
      if (card) return card;
    }
  }
}

/**
 * The feed's copy of a note, so its page can paint at once.
 * It is undefined when the note was opened from a link or from Saved.
 */
export function useCard(id: string) {
  const client = useQueryClient();
  return useQuery<Card>({ queryKey: ["card", id], queryFn: skipToken, initialData: () => loadedCard(client, id) }).data;
}

export function useToggleLike() {
  const client = useQueryClient();
  const asMember = useMemberAction();
  // While a newer tap on the same note is on its way, that tap decides what is shown.
  const isLatest = (id: string) =>
    client.isMutating({ mutationKey: likeKey, predicate: mutation => (mutation.state.variables as LikeChange).id === id }) === 1;
  const { mutate } = useMutation({
    mutationKey: likeKey, scope: { id: "like" },
    mutationFn: ({ id, liked }: LikeChange) => api<{ likes: number }>(`/notes/${id}/like?enabled=${liked}`, { method: "PUT" }),
    onMutate: ({ id, liked }) => patchLikes(client, id, item => setLiked(item, liked)),
    onSuccess: ({ likes }, { id, liked }) => {
      if (isLatest(id)) patchLikes(client, id, item => withLikes(item, { likes, liked }));
    },
    onError: (error, { id, liked }) => {
      if (isLatest(id)) patchLikes(client, id, item => setLiked(item, !liked));
      showToast(message(error));
    },
  });
  return (id: string, liked: boolean) => asMember(() => {
    if (liked) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    mutate({ id, liked });
  });
}

export type NoteDetail = {
  note: Listing;
  owned: boolean;
  signedIn: boolean;
  file: { bytes: number | null; pages: number | null };
  author: {
    display_name: string; photo?: string; verified: boolean; uploads: number; followers: number;
    following: boolean; saved: boolean;
  };
  activity: { views: number; downloads: number } & Partial<Likes>;
  related: Pick<Listing, "id" | "title">[];
  distribution: { stars: number; votes: number }[];
  reviews: Review[];
  myReview: { stars: number; body: string | null }[];
};

export type Review = { display_name: string; stars: number; body: string | null; reviewed_at: string };

/** The note's own score. `author.rating` in the same response covers all of that person's notes. */
export function noteRating(distribution: NoteDetail["distribution"]) {
  const votes = distribution.reduce((sum, row) => sum + row.votes, 0);
  if (!votes) return;
  return { votes, average: (distribution.reduce((sum, row) => sum + row.stars * row.votes, 0) / votes).toFixed(1) };
}

export function useNote(id: string) {
  const client = useQueryClient();
  return useQuery({
    queryKey: ["note", id],
    queryFn: async ({ signal }) => {
      // The server counts a view for `opened`, so background refreshes leave it out.
      const opened = client.getQueryData(["note", id]) === undefined;
      const keepLikes = watchLikes(client);
      const detail = await api<NoteDetail>(`/notes/${id}${opened ? "?opened=true" : ""}`, { signal });
      if (!hasLikes(detail.activity)) return detail;
      const activity = keepLikes(id, detail.activity);
      patchLikes(client, id, item => withLikes(item, activity));
      return { ...detail, activity };
    },
  });
}

/** Bookmark the note or follow its author. Both flip a flag on `author`. */
export function useNoteToggle(id: string, field: "saved" | "following") {
  const client = useQueryClient();
  const asMember = useMemberAction();
  const key = ["note", id];
  function set(value: boolean) {
    client.setQueryData<NoteDetail>(key, data => data && {
      ...data, author: {
        ...data.author, [field]: value,
        followers: data.author.followers + (field === "following" ? (value ? 1 : -1) : 0),
      },
    });
  }
  const { mutate } = useMutation({
    scope: { id: field + id },
    mutationFn: (enabled: boolean) => api(`/notes/${id}/${field === "saved" ? "bookmark" : "follow"}?enabled=${enabled}`, { method: "PUT" }),
    onMutate: async enabled => {
      await client.cancelQueries({ queryKey: key });
      set(enabled);
    },
    onSuccess: () => { if (field === "saved") void client.invalidateQueries({ queryKey: ["saved-notes"] }); },
    onError: (error, enabled) => {
      set(!enabled);
      showToast(message(error));
    },
  });
  return (current: boolean) => asMember(() => {
    void Haptics.selectionAsync();
    mutate(!current);
  });
}
