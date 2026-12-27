import { useLocalSearchParams } from "expo-router";
import { MemberProfile } from "@/features/members/member";
import { usernameOf } from "@/lib/route-id";
import { BadLink } from "@/ui/bad-link";

/** The website's address for a profile by username. */
export default function UsernameRoute() {
  const username = usernameOf(useLocalSearchParams<{ username: string }>().username);
  return username ? <MemberProfile key={username} id={username} /> : <BadLink />;
}
