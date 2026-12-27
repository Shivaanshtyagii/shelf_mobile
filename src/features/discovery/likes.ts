import type { InfiniteData, QueryClient, QueryKey } from "@tanstack/react-query";
import type { Card, ListingPage } from "../listings/model";

export type Likes = { likes: number; liked: boolean };
export type LikeChange = { id: string; liked: boolean };
type Change = <T extends Likes>(item: T) => T;

export const likeKey = ["like"];
/** Every feed that holds cards, as its query key begins. */
export const feedKeys = [["explore"], ["campus"]] as const;

/** Safe to repeat: a note that is already in the wanted state keeps its count. */
export function setLiked<T extends Likes>(item: T, liked: boolean): T {
  return item.liked === liked ? item : { ...item, liked, likes: Math.max(0, item.likes + (liked ? 1 : -1)) };
}

/** Takes the server's word for both fields. */
export function withLikes<T extends Likes>(item: T, { likes, liked }: Likes): T {
  return item.likes === likes && item.liked === liked ? item : { ...item, likes, liked };
}

/** An API that predates these fields leaves them out of a note's activity. */
export function hasLikes(activity?: Partial<Likes>): activity is Likes {
  return typeof activity?.likes === "number" && typeof activity.liked === "boolean";
}

function update<T>(client: QueryClient, queryKey: QueryKey, patch: (data: T) => T) {
  for (const query of client.getQueryCache().findAll({ queryKey })) {
    const data = query.state.data as T | undefined;
    const next = data && patch(data);
    // Keep the old age, or a like would put off the next refresh of everything else in the feed.
    if (next && next !== data) client.setQueryData(query.queryKey, next, { updatedAt: query.state.isInvalidated ? 0 : query.state.dataUpdatedAt });
  }
}

function patchCard(card: Card, change: Change): Card {
  const metrics = card.metrics && change(card.metrics);
  return metrics === card.metrics ? card : { ...card, metrics };
}

/** Changes the copies behind a note's own page. */
export function patchNoteLikes(client: QueryClient, id: string, change: Change) {
  update<Card>(client, ["card", id], card => patchCard(card, change));
  update<{ activity: Partial<Likes> }>(client, ["note", id], note => {
    if (!hasLikes(note.activity)) return note;
    const activity = change(note.activity);
    return activity === note.activity ? note : { ...note, activity };
  });
}

/** Changes every cached copy of a note, so its page and all feeds agree. */
export function patchLikes(client: QueryClient, id: string, change: Change) {
  patchNoteLikes(client, id, change);
  for (const feeds of feedKeys) update<InfiniteData<ListingPage, number>>(client, feeds, feed => {
    let changed = false;
    const pages = feed.pages.map(page => {
      const index = page.items.findIndex(item => item.id === id);
      const card = index < 0 ? undefined : patchCard(page.items[index], change);
      if (!card || card === page.items[index]) return page;
      changed = true;
      return { ...page, items: page.items.map(item => item.id === id ? card : item) };
    });
    return changed ? { ...feed, pages } : feed;
  });
}

/**
 * Call this before a request that returns likes, and pass each result through what it returns.
 * A like tapped or finished while the request was out may be missing from its answer, so it is put back.
 */
export function watchLikes(client: QueryClient) {
  const all = () => client.getMutationCache().findAll({ mutationKey: likeKey });
  const settled = new Set(all().filter(mutation => mutation.state.status !== "pending"));
  return <T extends Likes>(id: string, item: T): T => {
    const latest = all().filter(mutation => !settled.has(mutation) && mutation.state.status !== "error")
      .map(mutation => mutation.state.variables as LikeChange).filter(change => change.id === id).at(-1);
    return latest ? setLiked(item, latest.liked) : item;
  };
}
