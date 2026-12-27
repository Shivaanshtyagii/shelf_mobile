import { useLocalSearchParams } from "expo-router";
import { MemberProfile } from "@/features/members/member";
import { routeId } from "@/lib/route-id";
import { BadLink } from "@/ui/bad-link";

export default function MemberRoute() {
  const id = routeId(useLocalSearchParams<{ id: string }>().id);
  return id ? <MemberProfile key={id} id={id} /> : <BadLink />;
}
