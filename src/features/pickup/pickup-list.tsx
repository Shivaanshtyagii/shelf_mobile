import { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { Button, Divider } from "@/ui/controls";
import { Field } from "@/ui/field";
import { Failure } from "@/ui/page";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";
import { meetingTime, pickupActions, useChangePickup, type Pickup, type PickupStatus } from "./data";
import { PickupPlace } from "./pickup-map";
import { PlaceField } from "./place-field";

const labels: Record<PickupStatus, string> = { REQUESTED: "Requested", ACCEPTED: "Accepted", DECLINED: "Declined", COLLECTED: "Collected", CANCELLED: "Cancelled" };
const actions: Partial<Record<PickupStatus, string>> = { ACCEPTED: "Set a time", DECLINED: "Decline", COLLECTED: "Mark collected", CANCELLED: "Cancel pickup" };

export function PickupList({ pickups, viewer }: { pickups: Pickup[]; viewer: string }) {
  return pickups.map((pickup, index) => <View key={pickup.id}>{index > 0 && <Divider />}<PickupRow pickup={pickup} viewer={viewer} /></View>);
}

function PickupRow({ pickup, viewer }: { pickup: Pickup; viewer: string }) {
  const change = useChangePickup();
  const [scheduling, setScheduling] = useState(false);
  const offered = pickup.pickupLocation?.slice(0, 160) ?? "";
  const [form, setForm] = useState({ place: offered, placeId: offered === pickup.pickupLocation ? pickup.pickupPlaceId ?? null : null, date: "", time: "" });
  const open = pickup.status === "REQUESTED" || pickup.status === "ACCEPTED";
  const time = meetingTime(form.date, form.time);

  function act(status: PickupStatus) {
    if (status === "ACCEPTED") return setScheduling(!scheduling);
    if (status === "COLLECTED") return change.mutate({ id: pickup.id, status });
    Alert.alert(status === "CANCELLED" ? "Cancel this pickup?" : "Decline this pickup?", undefined, [
      { text: "Go back", style: "cancel" },
      { text: actions[status]!, style: "destructive", onPress: () => change.mutate({ id: pickup.id, status }) },
    ]);
  }

  return (
    <View style={styles.row}>
      <View>
        <Text variant="item">{pickup.listingTitle}</Text>
        <Text variant="meta">{pickup.sellerId === viewer ? "You’re giving this" : "You’re collecting this"}, {labels[pickup.status].toLowerCase()}</Text>
        {pickup.meetingTime && <Text>{new Date(pickup.meetingTime).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</Text>}
      </View>
      {/* Google's id belongs to the item's own place, so it only applies while the meeting is there. */}
      {open && (pickup.meetingLocation
        ? <PickupPlace address={pickup.meetingLocation} placeId={pickup.meetingLocation === pickup.pickupLocation ? pickup.pickupPlaceId : undefined} label="Meet at" />
        : pickup.pickupLocation && !scheduling && <PickupPlace address={pickup.pickupLocation} placeId={pickup.pickupPlaceId} label="Offered at" />)}
      <View style={styles.actions}>
        {pickupActions(pickup, viewer).map(status => <Button key={status} title={actions[status]!} quiet disabled={change.isPending} onPress={() => act(status)} />)}
      </View>
      {scheduling && pickup.status === "REQUESTED" && (
        <>
          <PlaceField label="Public meeting place" value={{ address: form.place, placeId: form.placeId }} onChange={({ address, placeId }) => setForm({ ...form, place: address, placeId })} maxLength={160} preview={false} />
          <Field label="Date" placeholder="31/12/2026" value={form.date} onChangeText={date => setForm({ ...form, date })} maxLength={10} keyboardType="numbers-and-punctuation" />
          <Field label="Time" placeholder="16:30" hint="24-hour time, in the future" value={form.time} onChangeText={time => setForm({ ...form, time })} maxLength={5} keyboardType="numbers-and-punctuation" />
          <Button title="Confirm pickup" busy={change.isPending} disabled={!form.place.trim() || !time}
            onPress={() => change.mutate({ id: pickup.id, status: "ACCEPTED", meetingLocation: form.place.trim(), meetingTime: time })} />
        </>
      )}
      <Failure error={change.error} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: space.md, paddingVertical: space.lg },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
