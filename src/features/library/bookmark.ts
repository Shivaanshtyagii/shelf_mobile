import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { useMemberAction } from "@/features/account/session";
import type { NoteDetail } from "@/features/discovery/data";
import type { Profile, ProfileNote } from "@/features/members/data";
import { api } from "@/lib/api";
import { patchQueries } from "@/lib/patch-queries";
import { switchOptions, watchSwitch } from "@/lib/switch";

/** Safe to repeat, like the others. */
export function setSaved(note: ProfileNote, saved: boolean): ProfileNote {
  return (note.saved ?? false) === saved ? note : { ...note, saved, saves: Math.max(0, (note.saves ?? 0) + (saved ? 1 : -1)) };
}

function showSaved(client: QueryClient, id: string, saved: boolean) {
  patchQueries<NoteDetail>(client, ["note", id], detail => detail.author.saved === saved ? detail : { ...detail, author: { ...detail.author, saved } });
  patchQueries<Profile>(client, ["members"], person => {
    const notes = person.notes.map(note => note.id === id ? setSaved(note, saved) : note);
    return notes.some((note, index) => note !== person.notes[index]) ? { ...person, notes } : person;
  });
}

export function bookmarkOptions(client: QueryClient) {
  return switchOptions(client, "bookmark", {
    send: ({ id, on }) => api(`/notes/${id}/bookmark?enabled=${on}`, { method: "PUT" }),
    show: ({ id, on }) => showSaved(client, id, on),
    done: () => { for (const queryKey of [["saved-notes"], ["my-listings", "counts"]]) void client.invalidateQueries({ queryKey }); },
  });
}

/** For requests that say whether a note is saved. See `watchSwitch`. */
export const watchSaved = (client: QueryClient) => watchSwitch(client, "bookmark");

export function useToggleSaved() {
  const asMember = useMemberAction();
  const { mutate } = useMutation(bookmarkOptions(useQueryClient()));
  return (id: string, current: boolean) => asMember(() => {
    void Haptics.selectionAsync();
    mutate({ id, on: !current });
  });
}
