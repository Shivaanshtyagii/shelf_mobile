import { returnRoute } from "@/lib/google";
import { commentRoute } from "@/lib/links";
import { resetRoute } from "@/lib/reset-link";

/** Links that carry a one-time code lose it here, before they become a route. The rest open as they are. */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  const route = returnRoute(path, initial);
  return route === path ? commentRoute(resetRoute(path)) : route;
}
