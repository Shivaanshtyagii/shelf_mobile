import { infiniteQueryOptions, queryOptions, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import { noteRating, type NoteDetail } from "@/features/discovery/data";
import { materialTypes, type Scope } from "@/features/listings/model";
import { api } from "@/lib/api";
import { count } from "@/lib/format";
import type { FilterGroup } from "@/ui/filters";

/** An API from before this app leaves out the last two. */
export type SavedNote = { id: string; title: string; scope?: Scope; published_at?: string | null };
const pageSize = 50;

export const savedFeed = infiniteQueryOptions({
  queryKey: ["saved-notes"], initialPageParam: 0,
  queryFn: ({ pageParam, signal }) => api<SavedNote[]>(`/saved-notes?offset=${pageParam}`, { signal }),
  getNextPageParam: (last, _all, offset) => last.length === pageSize ? offset + pageSize : undefined,
});

/** Every loaded note once. A note saved between two page requests moves the rest down, which can repeat one. */
export function savedRows(data?: InfiniteData<SavedNote[], number>) {
  return [...new Map(data?.pages.flat().map(note => [note.id, note])).values()];
}

/**
 * The list holds only titles, so each row on screen asks for its own details and keeps them for the visit.
 * Without `opened` the server doesn't count a view. It has its own key, or opening the note later wouldn't count either.
 */
export function savedDetails(client: QueryClient, id: string) {
  return queryOptions({
    queryKey: ["saved-details", id], staleTime: 60 * 60_000, gcTime: 60 * 60_000, retry: false,
    queryFn: ({ signal }) => api<NoteDetail>(`/notes/${id}`, { signal }),
    initialData: () => client.getQueryData<NoteDetail>(["note", id]),
  });
}

export function savedFacts({ note, file, author, distribution }: NoteDetail) {
  const kind = note.customMaterialType || (note.materialType && materialTypes[note.materialType]);
  return {
    topic: note.examName ? [note.examName, note.subject].filter(Boolean).join(" · ") : [note.subject, note.semester && `Semester ${note.semester}`].filter(Boolean).join(" · "),
    about: [kind, file.pages && count(file.pages, "page")].filter(Boolean).join(" · "),
    author: author.display_name, priceMinor: note.priceMinor, rating: noteRating(distribution),
  };
}

const orders = { SAVED: "Recently saved", PUBLISHED: "Recently published", TITLE: "Title, A to Z" } as const;
const places = { EXPLORE: "Explore", CAMPUS_MATERIALS: "Campus" } as const;
export type SavedQuery = { q: string; place: keyof typeof places | ""; order: keyof typeof orders };
export const allSaved: SavedQuery = { q: "", place: "", order: "SAVED" };

export function savedGroups(draft: SavedQuery): FilterGroup<SavedQuery>[] {
  return [
    { pill: "Sort by", title: "Sort by", options: Object.keys(orders), labels: orders, value: draft.order, initial: allSaved.order, pick: order => ({ ...draft, order: order as SavedQuery["order"] }) },
    { pill: "Saved from", title: "Saved from", options: Object.keys(places), labels: places, value: draft.place, pick: place => ({ ...draft, place: place as SavedQuery["place"] }) },
  ];
}

export function findSaved(notes: SavedNote[], { q, place, order }: SavedQuery) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = notes.filter(note => (!place || (note.scope ?? "EXPLORE") === place) && words.every(word => note.title.toLowerCase().includes(word)));
  if (order === "TITLE") return found.sort((a, b) => a.title.localeCompare(b.title));
  return order === "PUBLISHED" ? found.sort((a, b) => (Date.parse(b.published_at ?? "") || 0) - (Date.parse(a.published_at ?? "") || 0)) : found;
}
