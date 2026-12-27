import { useState } from "react";
import { colors } from "./theme";

/** Props for a RefreshControl. The spinner shows only for a pull, never for a background refresh. */
export function usePullToRefresh(reload: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);
  async function onRefresh() {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  }
  return { refreshing, onRefresh, tintColor: colors.shelf, colors: [colors.shelf] };
}
