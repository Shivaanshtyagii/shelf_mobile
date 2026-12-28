import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { useMemberAction } from "@/features/account/session";
import type { NoteDetail } from "@/features/discovery/data";
import { api } from "@/lib/api";
import { patchQueries } from "@/lib/patch-queries";
import { switchOptions, watchSwitch } from "@/lib/switch";
import type { Profile } from "./data";

type Followed = { following: boolean; followers: number };

/** Safe to repeat: someone already in the wanted state keeps their count. */
export function setFollowing<T extends Followed>(person: T, following: boolean): T {
  return person.following === following ? person : { ...person, following, followers: Math.max(0, person.followers + (following ? 1 : -1)) };
}

/** A profile can be cached under an id and under a username, and each note carries its own copy of the author. */
function showFollowing(client: QueryClient, member: string, following: boolean) {
  patchQueries<Profile>(client, ["members"], person => person.id === member ? setFollowing(person, following) : person);
  patchQueries<NoteDetail>(client, ["note"], detail => {
    const author = detail.note.ownerId === member ? setFollowing(detail.author, following) : detail.author;
    return author === detail.author ? detail : { ...detail, author };
  });
}

/** `id` is the member's id. The server doesn't take a username for this. */
export function followOptions(client: QueryClient) {
  return switchOptions(client, "follow", {
    send: ({ id, on }) => api(`/members/${id}/follow?enabled=${on}`, { method: "PUT" }),
    show: ({ id, on }) => showFollowing(client, id, on),
    done: () => void client.invalidateQueries({ queryKey: ["my-listings", "counts"] }),
  });
}

/** For requests that return a person. See `watchSwitch`. */
export function watchFollowing(client: QueryClient) {
  const change = watchSwitch(client, "follow");
  return <T extends Followed>(member: string, person: T): T => {
    const following = change(member);
    return following === undefined ? person : setFollowing(person, following);
  };
}

export function useToggleFollow() {
  const asMember = useMemberAction();
  const { mutate } = useMutation(followOptions(useQueryClient()));
  return (member: string, current: boolean) => asMember(() => {
    void Haptics.selectionAsync();
    mutate({ id: member, on: !current });
  });
}
