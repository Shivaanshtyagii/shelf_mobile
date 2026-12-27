import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import type { Review } from "@/features/discovery/data";
import { api } from "@/lib/api";
import { count } from "@/lib/format";
import { Button } from "@/ui/controls";
import { showToast } from "@/ui/feedback";
import { Field } from "@/ui/field";
import { Icon } from "@/ui/icon";
import { Failure } from "@/ui/page";
import { PressableScale } from "@/ui/pressable-scale";
import { Text } from "@/ui/text";
import { colors, space } from "@/ui/theme";

/** Rate a note or a member. `path` is the rating address and `queryKey` the page that shows the result. */
export function RateForm({ path, queryKey, mine }: { path: string; queryKey: string[]; mine?: { stars: number; body: string | null } }) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [stars, setStars] = useState(mine?.stars ?? 0);
  const [body, setBody] = useState(mine?.body ?? "");
  const save = useMutation({
    // Sending the same rating again replaces it, so a retry is harmless.
    mutationFn: () => api(path, { method: "PUT", body: { stars, body: body.trim() } }),
    onSuccess: () => {
      setOpen(false);
      showToast("Rating saved.");
      void client.invalidateQueries({ queryKey });
      void client.invalidateQueries({ queryKey: ["explore"] });
    },
  });
  if (!open) return <View style={styles.start}><Button title={mine ? `Change your rating (${count(mine.stars, "star")})` : "Rate"} icon="star" quiet onPress={() => setOpen(true)} /></View>;
  return (
    <View style={styles.form}>
      <View style={styles.stars}>
        {[1, 2, 3, 4, 5].map(value => (
          <PressableScale key={value} onPress={() => { void Haptics.selectionAsync(); setStars(value); }} accessibilityLabel={count(value, "star")} accessibilityState={{ selected: stars === value }} style={styles.star}>
            <Icon name="star" size={30} color={colors.star} filled={value <= stars} />
          </PressableScale>
        ))}
      </View>
      <Field prose multiline label="Review (optional)" value={body} onChangeText={setBody} maxLength={1200} />
      <Failure error={save.error} />
      <Button title="Save rating" busy={save.isPending} disabled={!stars} onPress={() => save.mutate()} />
      <Button title="Cancel" quiet onPress={() => setOpen(false)} />
    </View>
  );
}

export function Reviews({ reviews }: { reviews: Review[] }) {
  return reviews.filter(review => review.body).slice(0, 5).map(review => (
    <View key={review.display_name + review.reviewed_at}>
      <Text selectable>{review.body}</Text>
      <Text variant="meta">{review.display_name}, {count(review.stars, "star")}</Text>
    </View>
  ));
}

const styles = StyleSheet.create({
  start: { alignSelf: "flex-start" },
  form: { gap: space.md },
  stars: { flexDirection: "row", gap: space.xs },
  star: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
