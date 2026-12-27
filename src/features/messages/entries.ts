export type Entry = {
  id: number; body: string; sent_at: string; outgoing?: boolean; delivery_id?: number; delivered?: boolean | null; unread?: boolean;
  filename?: string | null; peer: string; display_name: string; peer_name?: string; unread_count?: number;
};

/** Newest first. Where both lists have an entry, the first one wins, so pass the fresher list first. */
export function mergeEntries(first: Entry[], second: Entry[], identity: (entry: Entry) => string | number) {
  const known = new Set(first.map(identity));
  return [...first, ...second.filter(entry => !known.has(identity(entry)))].sort((a, b) => b.id - a.id);
}

export function receipt({ outgoing, delivered, unread }: Entry) {
  if (!outgoing) return undefined;
  return delivered ? (unread ? "Delivered" : "Read") : "Sent";
}
