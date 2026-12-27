import { useLocalSearchParams } from "expo-router";
import { Reader } from "@/features/discovery/reader";
import { routeId } from "@/lib/route-id";
import { BadLink } from "@/ui/bad-link";

export default function ReadRoute() {
  const id = routeId(useLocalSearchParams<"/notes/[id]/read">().id);
  return id ? <Reader id={id} /> : <BadLink />;
}
