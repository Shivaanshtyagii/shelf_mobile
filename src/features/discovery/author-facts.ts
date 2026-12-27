import { count } from "@/lib/format";
import type { NoteDetail } from "./data";

/**
 * What a note's page says about its author, line by line. The check is of an email address, not of a college,
 * and the rating covers all of the author's notes, not the one on the page. An older API leaves some of it out.
 */
export function authorFacts({ uploads, followers, verified, created_at, rating, rating_count, downloads }: NoteDetail["author"]) {
  const lines = [
    [count(uploads, "note"), count(followers, "follower")],
    [verified && "Email verified", created_at && `${verified ? "joined" : "Joined"} ${new Date(created_at).getFullYear()}`],
    [rating != null && !!rating_count && `${rating.toFixed(1)} stars from ${count(rating_count, "rating")} across all their notes`, downloads != null && count(downloads, "download")],
  ];
  return lines.map(line => line.filter(Boolean).join(", ")).filter(Boolean);
}
