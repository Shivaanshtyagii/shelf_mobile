import { returnRoute } from "@/lib/google";

/** Google's return link carries a one-time code. Take it out before the link becomes a route. */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  return returnRoute(path, initial);
}
