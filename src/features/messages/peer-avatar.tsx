import { usePrivateImage } from "@/lib/private-image";
import { Avatar } from "@/ui/avatar";

/** Someone in a conversation. A new photo has a new id, so a changed picture appears with the next refresh. */
export function PeerAvatar({ name, peer, photo, size }: { name: string; peer: string; photo?: string | null; size?: number }) {
  return <Avatar name={name} size={size} file={usePrivateImage(photo ? { path: `/messages/people/${peer}/photo/${photo}`, name: "photo-" + photo } : undefined)} />;
}

/** The member's own picture. */
export function OwnAvatar({ name, photo, size }: { name: string; photo?: string | null; size?: number }) {
  return <Avatar name={name} size={size} file={usePrivateImage(photo ? { path: "/account/profile/photo/" + photo, name: "photo-" + photo } : undefined)} />;
}
