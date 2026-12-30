import { useLocalSearchParams } from "expo-router";
import { ListingEditor } from "@/features/listings/listing-form";
import { scopeLabels, type Scope } from "@/features/listings/model";
import { routeId } from "@/lib/route-id";
import { BadLink } from "@/ui/bad-link";

export default function UploadRoute() {
  const { id, scope } = useLocalSearchParams<{ id?: string; scope?: string }>();
  return id !== undefined && !routeId(id) ? <BadLink /> : <ListingEditor id={routeId(id)} scope={scope && Object.hasOwn(scopeLabels, scope) ? scope as Scope : undefined} />;
}
