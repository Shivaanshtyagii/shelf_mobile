export type Entry = {
  id: number; body: string; sent_at: string; outgoing?: boolean; delivery_id?: number; delivered?: boolean | null; unread?: boolean;
  filename?: string | null; peer: string; display_name: string; peer_name?: string; unread_count?: number;
  /** The other person's photo: in the inbox, and in a conversation. */
  photo_asset_id?: string | null; peer_photo_asset_id?: string | null;
};

/** Newest first. Where both lists have an entry, the first one wins, so pass the fresher list first. */
export function mergeEntries(first: Entry[], second: Entry[], identity: (entry: Entry) => string | number) {
  const known = new Set(first.map(identity));
  return [...first, ...second.filter(entry => !known.has(identity(entry)))].sort((a, b) => b.id - a.id);
}

/** The rows loaded so far, newest first and without gaps. `more` says that older ones are on the server. */
export type History = { entries: Entry[]; more: boolean };
/** The server's page size, for a conversation and for the inbox. */
export const pageSize = 50;

/**
 * Joins the newest page to the rows already loaded. A full page that shares no row with them may have others in between,
 * so the loaded rows start again from that page. Ids can't show this: other people's messages use the numbers in between.
 */
export function refreshHistory(recent: Entry[], known: History | undefined, identity: (entry: Entry) => string | number): History {
  const full = recent.length === pageSize;
  const ids = new Set(recent.map(entry => entry.id));
  if (!full || !known?.entries.some(entry => ids.has(entry.id))) return { entries: recent, more: full };
  const entries = mergeEntries(recent, known.entries, identity);
  return { entries, more: known.entries.at(-1)!.id > recent.at(-1)!.id || known.more };
}

/** Adds the page asked for after the row `last`. If the rows no longer end there, the page belongs somewhere else and is dropped. */
export function appendOlder(data: History, page: Entry[], last: number, identity: (entry: Entry) => string | number): History {
  if (data.entries.at(-1)?.id !== last) return data;
  return { entries: mergeEntries(data.entries, page, identity), more: page.length === pageSize };
}

/** Whether older messages that aren't loaded can be unread. Reading goes in order, so one read message settles all before it. */
export function hidesUnread({ entries, more }: History) {
  const incoming = entries.filter(entry => !entry.outgoing);
  return more && incoming.length > 0 && incoming.every(entry => entry.unread);
}

/** The newest message to mark as read. The server also marks everything before it, so that has to be loaded first. */
export function readThrough(history: History) {
  return hidesUnread(history) ? undefined : history.entries.find(entry => !entry.outgoing && entry.unread)?.id;
}

export function receipt({ outgoing, delivered, unread }: Entry) {
  if (!outgoing) return undefined;
  return delivered ? (unread ? "Delivered" : "Read") : "Sent";
}
