import { useMutation } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { itemConditions, saleTypes, type Card } from "@/features/listings/model";
import { useRequestPickup } from "@/features/pickup/data";
import { api } from "@/lib/api";
import { apiUrl } from "@/lib/config";
import { price } from "@/lib/format";
import { Button } from "@/ui/controls";
import { showToast } from "@/ui/feedback";
import { Field } from "@/ui/field";
import { Failure } from "@/ui/page";
import { Text } from "@/ui/text";
import { colors, column, radius, space } from "@/ui/theme";

/** A marketplace item. Everything about it is in the feed, so it needs no page of its own. */
export function ItemCard({ item, own }: { item: Card; own: boolean }) {
  const router = useRouter();
  const request = useRequestPickup();
  const [reporting, setReporting] = useState(false);
  const facts = [item.brandModel, item.itemCondition && itemConditions[item.itemCondition], item.saleType === "NEGOTIABLE" && saleTypes.NEGOTIABLE].filter(Boolean).join(", ");
  return (
    <View style={styles.card}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos}>
        {Array.from({ length: 1 + (item.extraPhotoCount ?? 0) }, (_, index) => (
          <Image key={index} source={`${apiUrl}/published/${item.id}/file${index ? `?photo=${index}` : ""}`} style={styles.photo} contentFit="cover" cachePolicy="disk"
            recyclingKey={item.id + index} accessibilityLabel={`${item.title}, photo ${index + 1}`} />
        ))}
      </ScrollView>
      <View>
        <Text variant="heading">{item.title}</Text>
        <Text variant="label" color={colors.leaf}>{price(item.priceMinor)}</Text>
        {facts !== "" && <Text variant="meta">{facts}</Text>}
        {item.pickupLocation && <Text variant="meta">Pickup at {item.pickupLocation}</Text>}
      </View>
      <Text selectable>{item.description}</Text>
      {own ? <View style={styles.actions}><Button title="Edit" quiet onPress={() => router.push(`/upload?id=${item.id}`)} /></View> : (
        <>
          <View style={styles.actions}>
            <Button title="Request pickup" busy={request.isPending} disabled={request.isSuccess} onPress={() => request.mutate(item.id, { onSuccess: () => router.push("/activity") })} />
            {item.ownerId && <Button title="Message seller" quiet onPress={() => router.push(`/messages/${item.ownerId}`)} />}
            <Button title="Report" quiet onPress={() => setReporting(!reporting)} />
          </View>
          <Failure error={request.error} />
          {reporting && <ReportForm listingId={item.id} onDone={() => setReporting(false)} />}
        </>
      )}
    </View>
  );
}

function ReportForm({ listingId, onDone }: { listingId: string; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const report = useMutation({
    mutationFn: () => api(`/moderation/listings/${listingId}/reports`, { method: "POST", body: { reason: reason.trim() } }),
    onSuccess: () => { showToast("Reported. A moderator will look at it."); onDone(); },
  });
  return (
    <View style={styles.report}>
      <Field prose multiline label="What’s wrong with this listing?" value={reason} onChangeText={setReason} maxLength={800} />
      <Failure error={report.error} />
      <Button title="Send report" busy={report.isPending} disabled={!reason.trim()} onPress={() => report.mutate()} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { ...column, gap: space.md, paddingVertical: space.xl },
  photos: { gap: space.sm },
  photo: { width: 220, height: 165, borderRadius: radius.control, backgroundColor: colors.sunken },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
  report: { gap: space.md },
});
