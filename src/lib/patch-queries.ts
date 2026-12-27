import type { QueryClient, QueryKey } from "@tanstack/react-query";

/** Changes every cached answer under a key. `patch` returns the same object where there is nothing to change. */
export function patchQueries<T>(client: QueryClient, queryKey: QueryKey, patch: (data: T) => T) {
  for (const query of client.getQueryCache().findAll({ queryKey })) {
    const data = query.state.data as T | undefined;
    const next = data && patch(data);
    // Keep the old age, or a tap would put off the next refresh of everything else in the answer.
    if (next && next !== data) client.setQueryData(query.queryKey, next, { updatedAt: query.state.isInvalidated ? 0 : query.state.dataUpdatedAt });
  }
}
