import { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { Button, Divider } from "@/ui/controls";
import { Field } from "@/ui/field";
import { Failure } from "@/ui/page";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";
import { meetingTime, pickupActions, useChangePickup, type Pickup, type PickupStatus } from "./data";

const labels: Record<PickupStatus, string> = { REQUESTED: "Requested", ACCEPTED: "Accepted", DECLINED: "Declined", COLLECTED: "Collected", CANCELLED: "Cancelled" };
const actions: Partial<Record<PickupStatus, string>> = { ACCEPTED: "Set a time", DECLINED: "Decline", COLLECTED: "Mark collected", CANCELLED: "Cancel pickup" };

export function PickupList({ pickups, viewer }: { pickups: Pickup[]; viewer: string }) {
  return pickups.map((pickup, index) => <View key={pickup.id}>{index > 0 && <Divider />}<PickupRow pickup={pickup} viewer={viewer} /></View>);
}

function PickupRow({ pickup, viewer }: { pickup: Pickup; viewer: string }) {
  const change = useChangePickup();
  const [scheduling, setScheduling] = useState(false);
  const [form, setForm] = useState({ place: "", date: "", time: "" });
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
        {pickup.meetingLocation && pickup.meetingTime && <Text>{pickup.meetingLocation}, {new Date(pickup.meetingTime).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</Text>}
      </View>
      <View style={styles.actions}>
        {pickupActions(pickup, viewer).map(status => <Button key={status} title={actions[status]!} quiet disabled={change.isPending} onPress={() => act(status)} />)}
      </View>
      {scheduling && pickup.status === "REQUESTED" && (
        <>
          <Field prose label="Public meeting place" value={form.place} onChangeText={place => setForm({ ...form, place })} maxLength={160} />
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
