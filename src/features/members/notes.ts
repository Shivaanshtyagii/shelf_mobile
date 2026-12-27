import { count, price } from "@/lib/format";
import type { ProfileNote } from "./data";

export const noteSorts = { recent: "Most recent", saved: "Most saved", rated: "Highest rated" } as const;
export type NoteFilter = { search: string; subject: string; sort: keyof typeof noteSorts };
export const noFilter: NoteFilter = { search: "", subject: "", sort: "recent" };
/** How many notes a profile shows at first, and how many each tap adds. */
export const batch = 12;

/** The server sends a member's notes newest first, and equal ones stay in that order. */
export function findNotes(notes: ProfileNote[], { search, subject, sort }: NoteFilter) {
  const words = search.trim().toLowerCase();
  const found = notes.filter(note => (!subject || note.subject === subject) && `${note.title} ${note.subject}`.toLowerCase().includes(words));
  if (sort === "saved") found.sort((a, b) => (b.saves ?? 0) - (a.saves ?? 0));
  if (sort === "rated") found.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  return found;
}

/** The subjects a member shares, the most frequent first. */
export function subjectsOf(notes: ProfileNote[]) {
  const counts = new Map<string, number>();
  for (const { subject } of notes) if (subject) counts.set(subject, (counts.get(subject) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).map(([subject]) => subject);
}

export function noteFacts({ subject, price_minor, pages, published_at, rating }: ProfileNote) {
  return [
    subject, price(price_minor), pages && count(pages, "page"), published_at && new Date(published_at).getFullYear(),
    rating == null ? "not rated yet" : `${rating.toFixed(1)} stars`,
  ].filter(Boolean).join(", ");
}
