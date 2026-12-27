import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useSignedIn } from "@/lib/session";

export type PickupStatus = "REQUESTED" | "ACCEPTED" | "DECLINED" | "COLLECTED" | "CANCELLED";
export type Pickup = {
  id: string; listingId: string; listingTitle: string; buyerId: string; sellerId: string; status: PickupStatus;
  meetingLocation: string | null; meetingTime: string | null;
  /** Where the item is offered. An API from before this app leaves both out. */
  pickupLocation?: string | null; pickupPlaceId?: string | null;
};

const key = ["pickups"];

export function usePickups(peer?: string) {
  return useQuery({ queryKey: [...key, peer ?? "all"], enabled: useSignedIn(), queryFn: ({ signal }) => api<Pickup[]>("/pickup" + (peer ? "?peer=" + peer : ""), { signal }) });
}

export function useRequestPickup() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (listingId: string) => api<Pickup>("/pickup", { method: "POST", body: { listingId } }),
    onSettled: () => void client.invalidateQueries({ queryKey: key }),
  });
}

export function useChangePickup() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; status: PickupStatus; meetingLocation?: string; meetingTime?: string }) => api<Pickup>("/pickup/" + id, { method: "POST", body }),
    // Someone else may have changed it first, so read it again after a refusal too.
    onSettled: () => void client.invalidateQueries({ queryKey: key }),
  });
}

/** What this member may do next. The server applies the same rules. */
export function pickupActions({ status, sellerId }: Pick<Pickup, "status" | "sellerId">, viewer: string): PickupStatus[] {
  const seller = sellerId === viewer;
  if (status === "REQUESTED") return seller ? ["ACCEPTED", "DECLINED", "CANCELLED"] : ["CANCELLED"];
  if (status === "ACCEPTED") return seller ? ["COLLECTED", "CANCELLED"] : ["CANCELLED"];
  return [];
}

/** Reads "31/12/2026" and "16:30" as local time. Undefined when it isn't a real moment in the future. */
export function meetingTime(date: string, time: string, now = Date.now()) {
  const day = date.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/), clock = time.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!day || !clock) return undefined;
  const [d, m, y, h, min] = [...day.slice(1), ...clock.slice(1)].map(Number);
  const moment = new Date(y, m - 1, d, h, min);
  // Date rolls 31/02 over to March.
  const real = moment.getDate() === d && moment.getMonth() === m - 1 && moment.getHours() === h && min < 60;
  return real && moment.getTime() > now ? moment.toISOString() : undefined;
}
