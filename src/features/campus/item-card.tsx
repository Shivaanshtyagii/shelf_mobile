import { useMutation } from "@tanstack/react-query";
import * as Sharing from "expo-sharing";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useMemberAction } from "@/features/account/session";
import { itemConditions, saleTypes, type Card } from "@/features/listings/model";
import { useRequestPickup } from "@/features/pickup/data";
import { PickupPlace } from "@/features/pickup/pickup-map";
import { message } from "@/lib/errors";
import { price } from "@/lib/format";
import { downloadedPhoto, publishedPhotos } from "@/lib/note-files";
import { Button } from "@/ui/controls";
import { showToast } from "@/ui/feedback";
import { PhotoStrip } from "@/ui/gallery";
import { Failure } from "@/ui/page";
import { Text } from "@/ui/text";
import { colors, column, space } from "@/ui/theme";

/** A marketplace item. Everything about it is in the feed, so it needs no page of its own. */
export function ItemCard({ item, own }: { item: Card; own: boolean }) {
  const router = useRouter();
  const request = useRequestPickup();
  const asMember = useMemberAction();
  const share = useMutation({
    mutationFn: async (photo: number) => Sharing.shareAsync(await downloadedPhoto(item, photo), { mimeType: "image/jpeg", UTI: "public.jpeg" }),
    onError: error => showToast(message(error)),
  });
  const facts = [item.brandModel, item.itemCondition && itemConditions[item.itemCondition], item.saleType === "NEGOTIABLE" && saleTypes.NEGOTIABLE].filter(Boolean).join(", ");
  return (
    <View style={styles.card}>
      <PhotoStrip key={item.id} photos={publishedPhotos(item)} title={item.title} onShare={index => { if (!share.isPending) share.mutate(index); }} />
      <View>
        <Text variant="heading">{item.title}</Text>
        <Text variant="label" color={colors.leaf}>{price(item.priceMinor)}</Text>
        {facts !== "" && <Text variant="meta">{facts}</Text>}
      </View>
      <Text selectable>{item.description}</Text>
      {item.pickupLocation && <PickupPlace key={item.id + item.pickupLocation} address={item.pickupLocation} placeId={item.pickupPlaceId} />}
      {own ? <View style={styles.actions}><Button title="Edit" quiet onPress={() => router.push(`/upload?id=${item.id}`)} /></View> : (
        <>
          <View style={styles.actions}>
            <Button title="Request pickup" busy={request.isPending} disabled={request.isSuccess} onPress={() => request.mutate(item.id, { onSuccess: () => router.push("/activity") })} />
            {item.ownerId && <Button title="Message seller" quiet onPress={() => router.push(`/messages/${item.ownerId}`)} />}
            <Button title="Report" quiet onPress={() => asMember(() => router.push(`/report?id=${item.id}`))} />
          </View>
          <Failure error={request.error} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { ...column, gap: space.md, paddingVertical: space.xl },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
});
