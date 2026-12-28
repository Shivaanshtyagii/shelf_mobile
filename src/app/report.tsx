import { useLocalSearchParams } from "expo-router";
import { Report } from "@/features/moderation/report";
import { routeId } from "@/lib/route-id";
import { BadLink } from "@/ui/bad-link";

export default function ReportRoute() {
  const id = routeId(useLocalSearchParams<{ id?: string }>().id);
  return id ? <Report id={id} /> : <BadLink />;
}
