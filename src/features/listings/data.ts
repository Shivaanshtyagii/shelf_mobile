import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { message } from "@/lib/errors";
import { useSignedIn } from "@/lib/session";
import { showToast } from "@/ui/feedback";
import type { Listing, Scope } from "./model";

export type CatalogItem = { code: string; category: string; subcategory: string; item: string };
export type Counts = { published: number; drafts: number; pending: number; saved: number; views: number; followers: number; following: number };

const rows = 20;

/** Sends a finished draft as it is. The server refuses it when the draft changed somewhere else, or still lacks something. */
export function usePublishDraft() {
  const refresh = useRefreshListings();
  return useMutation({
    mutationFn: ({ id, revision }: Pick<Listing, "id" | "revision">) => api<Listing>(`/listings/${id}/publish`, { method: "POST", body: { revision } }),
    onSuccess: saved => showToast(saved.status === "PENDING" ? "Sent. We’re checking it before it goes live." : "Published."),
    onError: error => showToast(message(error)),
    onSettled: (_data, _error, { id }) => refresh(id),
  });
}

/** Takes an item off the marketplace once it is gone. */
export function useCloseListing() {
  const refresh = useRefreshListings();
  return useMutation({
    mutationFn: (id: string) => api<Listing>(`/listings/${id}/archive`, { method: "POST" }),
    onSuccess: () => showToast("Closed. It’s under Drafts until you delete it."),
    onError: error => showToast(message(error)),
    onSettled: (_data, _error, id) => refresh(id),
  });
}

/** Whether this environment has storage at all. Without it a listing can only be saved as a draft. */
export function useCapabilities() {
  return useQuery({ queryKey: ["capabilities"], queryFn: ({ signal }) => api<{ assets: boolean }>("/capabilities", { signal }) });
}

export function useMarketplaceCatalog(enabled: boolean) {
  return useQuery({ queryKey: ["marketplace-catalog"], enabled, queryFn: ({ signal }) => api<CatalogItem[]>("/marketplace/catalog", { signal }) });
}

export function useCounts() {
  return useQuery({ queryKey: ["my-listings", "counts"], enabled: useSignedIn(), queryFn: ({ signal }) => api<Counts>("/listings/mine/counts", { signal }) });
}

/** How long to wait before looking at a running scan again, or false to stop. Slows down with age and gives up after three minutes. */
export function scanDelay(scanning: boolean, age: number) {
  return scanning && age < 3 * 60_000 ? Math.min(30_000, Math.max(4000, age / 2)) : false;
}

/** `since` is when the member last came to this screen. The query client also stops polling in the background and offline. */
export function useMyListings({ drafts, title, scope, since }: { drafts: boolean; title: string; scope: Scope | ""; since: number }) {
  return useInfiniteQuery({
    queryKey: ["my-listings", { drafts, title, scope }], enabled: useSignedIn(), initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => {
      const parameters = new URLSearchParams({ drafts: String(drafts), page: String(pageParam) });
      if (title) parameters.set("title", title);
      if (scope) parameters.set("scope", scope);
      return api<Listing[]>("/listings/mine?" + parameters, { signal });
    },
    // The server sends one row more than a page to say that there is another.
    getNextPageParam: (last, _all, page) => last.length > rows ? page + 1 : undefined,
    select: data => data.pages.flatMap(page => page.slice(0, rows)),
    refetchInterval: ({ state }) => scanDelay(Boolean(state.data?.pages.flat().some(row => row.scanInProgress)), Date.now() - since),
  });
}

export function useOwnListing(id: string) {
  return useQuery({
    // An old revision can't be saved, so always start from the current one.
    // Then hold still: a newer revision arriving under an open form would let it overwrite someone's other edit.
    queryKey: ["own-listing", id], enabled: useSignedIn(), staleTime: 0, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false,
    queryFn: ({ signal }) => api<Listing>("/listings/" + id, { signal }),
  });
}

/** After a listing changes, everything that may show it is out of date. */
export function useRefreshListings() {
  const client = useQueryClient();
  return (id?: string) => {
    for (const queryKey of [["my-listings"], ["explore"], ["campus"], ["members"]]) void client.invalidateQueries({ queryKey });
    if (!id) return;
    for (const queryKey of [["note", id], ["card", id], ["file", id]]) client.removeQueries({ queryKey, type: "inactive" });
    void client.invalidateQueries({ queryKey: ["note", id] });
  };
}

export function useDeleteListing() {
  const refresh = useRefreshListings();
  return useMutation({
    mutationFn: (id: string) => api("/listings/" + id, { method: "DELETE" }),
    onSuccess: () => showToast("Deleted."),
    onError: error => showToast(message(error)),
    // A lost answer may still have deleted it.
    onSettled: (_data, _error, id) => refresh(id),
  });
}
