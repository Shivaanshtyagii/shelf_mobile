import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { maxReason, statusLabel, type Decision } from "@/features/moderation/data";
import { PickupPlace } from "@/features/pickup/pickup-map";
import { api } from "@/lib/api";
import { ApiError, message } from "@/lib/errors";
import { price, relative } from "@/lib/format";
import { attachedPhotos, attachmentFile } from "@/lib/note-files";
import { Button } from "@/ui/controls";
import { showToast, Skeleton } from "@/ui/feedback";
import { Field } from "@/ui/field";
import { PhotoStrip } from "@/ui/gallery";
import { Failure } from "@/ui/page";
import { PdfScreen } from "@/ui/pdf-screen";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";
import { itemConditions, materialTypes, saleTypes, type Listing } from "./model";

/** Everything a listing says, in the order its form asks for it. */
export function listingFacts(listing: Listing): [string, string][] {
  const physical = listing.scope === "CAMPUS_MARKETPLACE";
  const kind = listing.customMaterialType || (listing.materialType && materialTypes[listing.materialType]);
  const facts: [string, string | null | undefined | false][] = [
    ["Kind", !physical && kind], ["Exam", listing.examName], ["Subject", !physical && listing.subject], ["Topics", listing.topics?.join(", ")],
    ["Branch", listing.branch], ["Semester", listing.semester ? String(listing.semester) : undefined],
    ["Brand or model", listing.brandModel], ["Condition", listing.itemCondition && itemConditions[listing.itemCondition]], ["Sale", listing.saleType && saleTypes[listing.saleType]],
    ["Price", price(listing.priceMinor)], ["Published", listing.publishedAt ? relative(listing.publishedAt).replace(/^(\d.*)$/, "$1 ago") : undefined],
  ];
  return facts.filter((fact): fact is [string, string] => Boolean(fact[1]));
}

/** The part of My listings that opens under a row. Files and decisions are only asked for once it is open. */
export function ListingDetails({ listing }: { listing: Listing }) {
  const [reading, setReading] = useState(false);
  const physical = listing.scope === "CAMPUS_MARKETPLACE";
  // Closing or taking down a listing gives up its files.
  const files = listing.assetId != null && listing.status !== "ARCHIVED";
  const decided = listing.status === "REJECTED" || listing.status === "ARCHIVED";
  return (
    <View style={styles.details}>
      {listing.description !== "" && <Text selectable>{listing.description}</Text>}
      <View>{listingFacts(listing).map(([name, value]) => <Text key={name} variant="meta">{name}: {value}</Text>)}</View>
      {decided && <Decisions listing={listing} />}
      {files && physical && <PhotoStrip photos={attachedPhotos(listing)} title={listing.title} width={140} />}
      {files && !physical && <View style={styles.start}><Button title="Preview PDF" quiet onPress={() => setReading(true)} /></View>}
      {!files && listing.status !== "ARCHIVED" && <Text variant="meta">{physical ? "No photos yet." : "No PDF yet."}</Text>}
      {physical && listing.pickupLocation && <PickupPlace address={listing.pickupLocation} placeId={listing.pickupPlaceId} />}
      {reading && <PdfScreen title={listing.title} file={{ key: `${listing.id}-${listing.revision}`, load: () => attachmentFile(listing) }} onClose={() => setReading(false)} />}
    </View>
  );
}

/** Why a moderator refused or removed a listing, and a way to disagree once. */
function Decisions({ listing }: { listing: Listing }) {
  const [reason, setReason] = useState("");
  const [appealing, setAppealing] = useState(false);
  const history = useQuery({
    queryKey: ["my-listings", "history", listing.id, listing.revision, listing.status], staleTime: 60_000,
    queryFn: ({ signal }) => api<Decision[]>(`/moderation/listings/${listing.id}/history`, { signal }),
  });
  const decision = history.data?.find(row => row.outcome === listing.status);
  const appeal = useMutation({
    mutationFn: async () => {
      try {
        await api(`/moderation/decisions/${decision!.id}/appeals`, { method: "POST", body: { reason: reason.trim() } });
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) throw new ApiError(409, "You’ve already appealed this decision. The answer appears under Pickups and reports.");
        throw error;
      }
    },
    onSuccess: () => { setAppealing(false); showToast("Appeal sent. The answer appears under Pickups and reports."); },
  });
  if (history.isPending) return <Skeleton width="80%" height={15} />;
  if (history.isError) return <Text variant="meta">The reason didn’t load. {message(history.error)}</Text>;
  // A member can also close a listing by themselves, and the automatic check can refuse one without a note.
  if (!decision) return listing.status === "REJECTED" ? <Text>This wasn’t approved, and no reason was given. Check it against our rules, then send it again.</Text> : null;
  return (
    <View style={styles.decision}>
      <Text variant="label">{decision.outcome === "ARCHIVED" ? "Removed by a moderator" : statusLabel(decision.outcome)}</Text>
      <Text selectable>{decision.reason}</Text>
      {appeal.isSuccess ? <Text variant="meta">Appeal sent.</Text> : !appealing ? <View style={styles.start}><Button title="Appeal" quiet onPress={() => setAppealing(true)} /></View> : (
        <>
          <Field prose multiline label="Why should we look again?" value={reason} onChangeText={setReason} maxLength={maxReason} />
          <Failure error={appeal.error} />
          <Button title="Send appeal" busy={appeal.isPending} disabled={!reason.trim()} onPress={() => appeal.mutate()} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  details: { gap: space.md },
  start: { alignSelf: "flex-start" },
  decision: { gap: space.sm },
});
