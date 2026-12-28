import { infiniteQueryOptions, type InfiniteData } from "@tanstack/react-query";
import type { Scope } from "@/features/listings/model";
import { api } from "@/lib/api";

/** An API from before this app leaves out the last two. */
type SavedNote = { id: string; title: string; scope?: Scope; published_at?: string | null };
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
