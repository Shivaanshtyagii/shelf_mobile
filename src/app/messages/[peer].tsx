import { useLocalSearchParams } from "expo-router";
import { Thread } from "@/features/messages/thread";
import { routeId } from "@/lib/route-id";
import { BadLink } from "@/ui/bad-link";

export default function ThreadRoute() {
  const peer = routeId(useLocalSearchParams<{ peer: string }>().peer);
  return peer ? <Thread key={peer} peer={peer} /> : <BadLink />;
}
