import { useLocalSearchParams } from "expo-router";
import { NoteScreen } from "@/features/discovery/note-screen";
import { routeId } from "@/lib/route-id";
import { BadLink } from "@/ui/bad-link";

export default function NoteRoute() {
  const { id, comment } = useLocalSearchParams<{ id: string; comment?: string }>();
  const note = routeId(id);
  return note ? <NoteScreen key={note} id={note} shared={routeId(comment)} /> : <BadLink />;
}
