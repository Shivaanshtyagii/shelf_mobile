import { infiniteQueryOptions, keepPreviousData, type QueryClient } from "@tanstack/react-query";
import { loadFeedPage, nextFeedPage } from "@/features/discovery/data";
import { campusParams, samePlace, type CampusQuery } from "./query";

export function campusFeed(client: QueryClient, query: CampusQuery) {
  return infiniteQueryOptions({
    queryKey: ["campus", query] as const, initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => loadFeedPage(client, "/campus?" + campusParams(query, pageParam), signal),
    getNextPageParam: nextFeedPage,
    // Another college's rows, or the other scope's, would pass for the ones just chosen. Only a filter keeps the old rows meanwhile.
    placeholderData: (previous, last) => last && samePlace(last.queryKey[1], query) ? keepPreviousData(previous) : undefined,
  });
}
