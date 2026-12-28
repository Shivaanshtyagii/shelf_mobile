import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { NoteDetail } from "@/features/discovery/data";
import { setSaved, watchSaved } from "@/features/library/bookmark";
import type { itemConditions } from "@/features/listings/model";
import { api } from "@/lib/api";
import { watchFollowing } from "./follow";

/** An older API leaves out the optional ones. */
export type ProfileNote = {
  id: string; title: string; subject: string; price_minor: number; rating: number | null;
  published_at?: string | null; pages?: number | null; saves?: number; saved?: boolean;
};
export type Profile = {
  id: string; display_name: string; username: string; photo?: string | null; about: string | null; contact_email: string | null;
  college_name: string | null; course: string | null; specialisation: string | null; semester: number | null; study_year: number | null; graduation_year: number | null;
  campus_verified: boolean; following: boolean; followers: number; public_uploads: number; signedIn: boolean; canMessage: boolean;
  notes: ProfileNote[];
  marketplace: { id: string; title: string; item_condition: keyof typeof itemConditions | null; price_minor: number; pickup_location: string | null }[];
  ratings: Pick<NoteDetail, "distribution" | "reviews" | "myReview">;
};

/** `id` may also be a username. */
export async function loadMember(client: QueryClient, id: string, signal: AbortSignal): Promise<Profile> {
  const keepFollowing = watchFollowing(client), savedNow = watchSaved(client);
  const person = await api<Profile>("/members/" + id, { signal });
  return keepFollowing(person.id, {
    ...person, notes: person.notes.map(note => { const saved = savedNow(note.id); return saved === undefined ? note : setSaved(note, saved); }),
  });
}

export function useProfile(id: string) {
  const client = useQueryClient();
  return useQuery({ queryKey: ["members", id], queryFn: ({ signal }) => loadMember(client, id, signal) });
}
