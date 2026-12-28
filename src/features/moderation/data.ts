import type { Listing, Scope } from "@/features/listings/model";
import { api } from "@/lib/api";
import { ApiError } from "@/lib/errors";
import { publishedPhotos } from "@/lib/note-files";

/** The server's limit for every reason. */
export const maxReason = 800;

export type ReviewStatus = "PENDING" | "RESOLVED" | "DISMISSED" | "UPHELD";
export type Report = {
  id: string; listingId: string; reason: string; status: ReviewStatus; response: string | null; createdAt?: string;
  /** Null when the listing no longer exists, and left out by an older API. */
  listingTitle?: string | null; listingScope?: Scope | null;
  /** The API doesn't send these two yet. With them, a moderator sees all of a reported item's photos. */
  listingExtraPhotoCount?: number | null; listingPublishedAt?: string | null;
};
export type Appeal = { id: string; decisionId: number; reason: string; status: ReviewStatus; response: string | null; createdAt?: string };
export type Decision = { id: number; outcome: string; reason: string; createdAt: string };
type Check = { listing_id: string; moderation_status: string; sampled_pages: string; flagged_page_numbers: string; flag_reasons: string; text_snippet?: string | null };
export type Queue = { listings: Listing[]; reports: Report[]; appeals: Appeal[]; contentChecks?: Check[] };
export type PendingPhoto = { asset_id: string; moderation_status: string; flag_reason?: string | null };
export type CollegeRequest = { id: string; kind: "INSTITUTION" | "COURSE" | "AFFILIATION"; institutionId: string | null; name: string | null; detail: string | null };

/** PENDING_REVIEW reads as "Pending review". */
export function statusLabel(status: string) {
  const words = status.toLowerCase().replaceAll("_", " ");
  return words.slice(0, 1).toUpperCase() + words.slice(1);
}

export async function sendReport(listingId: string, reason: string) {
  try {
    await api(`/moderation/listings/${listingId}/reports`, { method: "POST", body: { reason: reason.trim() } });
  } catch (error) {
    // The server keeps one open report per member and listing.
    if (error instanceof ApiError && error.status === 409) throw new ApiError(409, "You’ve already reported this. A moderator will look at it.", "ALREADY_REPORTED");
    throw error;
  }
}

/**
 * The photos of a reported item. Unless the report says how many there are, only the cover is certain, and `complete` is false.
 * Without the listing's date a picture is only reused within `visit`, so an edited item never shows its old photo.
 */
export function reportedPhotos({ listingId, listingExtraPhotoCount: extra, listingPublishedAt }: Pick<Report, "listingId" | "listingExtraPhotoCount" | "listingPublishedAt">, visit: number) {
  const photos = publishedPhotos({ id: listingId, extraPhotoCount: extra ?? 0, publishedAt: listingPublishedAt ?? `visit-${visit}` });
  return { photos, complete: extra != null };
}

function list<T extends string | number>(json: string | null | undefined, kind: "string" | "number"): T[] {
  try {
    const values: unknown = JSON.parse(json || "[]");
    return Array.isArray(values) ? values.filter((value): value is T => typeof value === kind) : [];
  } catch {
    return [];
  }
}

/** What the automatic check found, with the pages worth opening: the flagged ones first. */
export function checkOf(queue: Queue, listingId: string) {
  const check = queue.contentChecks?.find(row => row.listing_id === listingId);
  if (!check) return undefined;
  const flagged = list<number>(check.flagged_page_numbers, "number"), sampled = list<number>(check.sampled_pages, "number");
  return {
    status: statusLabel(check.moderation_status), reasons: list<string>(check.flag_reasons, "string"), flagged, sampled,
    pages: [...new Set([...flagged, ...sampled])], snippet: check.text_snippet || undefined,
  };
}
