import { useLocalSearchParams } from "expo-router";
import { ListingEditor } from "@/features/listings/listing-form";
import { routeId } from "@/lib/route-id";
import { BadLink } from "@/ui/bad-link";

export default function UploadRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return id !== undefined && !routeId(id) ? <BadLink /> : <ListingEditor id={routeId(id)} />;
}
