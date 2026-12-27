import { useLocalSearchParams } from "expo-router";
import { NoteScreen } from "@/features/discovery/note-screen";
import { routeId } from "@/lib/route-id";
import { BadLink } from "@/ui/bad-link";

export default function NoteRoute() {
  const id = routeId(useLocalSearchParams<"/notes/[id]">().id);
  return id ? <NoteScreen id={id} /> : <BadLink />;
}
