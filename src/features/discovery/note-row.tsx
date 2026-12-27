import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { materialTypes, type Card } from "@/features/listings/model";
import { count, price } from "@/lib/format";
import { Skeleton } from "@/ui/feedback";
import { HeartButton } from "@/ui/heart-button";
import { Icon } from "@/ui/icon";
import { RowLink } from "@/ui/row-link";
import { Text } from "@/ui/text";
import { colors, gutter, radius, space } from "@/ui/theme";
import { Cover, coverHeight } from "./cover";

const coverWidth = 84;

export const NoteRow = memo(function NoteRow({ note, onLike }: { note: Card; onLike: (id: string, liked: boolean) => void }) {
  const { metrics } = note;
  const kind = note.customMaterialType || (note.materialType && materialTypes[note.materialType]);
  const about = [note.examName && note.subject, metrics?.pages && count(metrics.pages, "page"), kind].filter(Boolean).join(", ");
  return (
    // VoiceOver reads the row as one element and can't reach the heart inside it, so liking is also an action.
    <RowLink href={`/notes/${note.id}`} style={styles.row}
      accessibilityLabel={[
        note.title, note.examName, about, price(note.priceMinor), metrics?.rating != null && `rated ${metrics.rating} of 5`,
      ].filter(Boolean).join(", ")}
      accessibilityActions={metrics ? [{ name: "like", label: metrics.liked ? "Remove like" : "Like" }] : undefined}
      onAccessibilityAction={event => { if (metrics && event.nativeEvent.actionName === "like") onLike(note.id, !metrics.liked); }}>
      <View style={styles.cover}>
        <View style={styles.under} />
        <Cover note={note} width={coverWidth} />
      </View>
      <View style={styles.text}>
        <Text variant="meta" numberOfLines={1} style={styles.exam}>{note.examName ?? note.subject}</Text>
        <Text variant="item" numberOfLines={2}>{note.title}</Text>
        <Text variant="meta" numberOfLines={1}>{about}</Text>
        <View style={styles.footer}>
          <Text variant="label" color={note.priceMinor ? colors.ink : colors.leaf}>{price(note.priceMinor)}</Text>
          {metrics?.rating != null && (
            <View style={styles.rating} accessible accessibilityLabel={`Rated ${metrics.rating} from ${count(metrics.reviews, "review")}`}>
              <Icon name="star" size={14} color={colors.star} filled />
              <Text variant="meta">{metrics.rating.toFixed(1)} ({metrics.reviews})</Text>
            </View>
          )}
          <View style={styles.spacer} />
          {metrics && <HeartButton key={note.id} liked={metrics.liked} likes={metrics.likes} subject={note.title} onPress={() => onLike(note.id, !metrics.liked)} />}
        </View>
      </View>
    </RowLink>
  );
});

export function NoteRowSkeleton() {
  return (
    <View style={styles.row}>
      <Skeleton width={coverWidth} height={coverHeight(coverWidth)} />
      <View style={[styles.text, styles.loading]}>
        <Skeleton width="34%" height={12} />
        <Skeleton width="88%" height={17} />
        <Skeleton width="60%" height={12} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: "row", gap: space.lg, paddingHorizontal: gutter, paddingVertical: space.lg },
  cover: { alignSelf: "flex-start" },
  under: {
    ...StyleSheet.absoluteFill, borderRadius: radius.sheet, backgroundColor: colors.sheet, transform: [{ rotate: "-4deg" }],
    borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(23, 39, 39, 0.16)",
  },
  text: { flex: 1, gap: 2 },
  loading: { gap: space.md, paddingTop: space.xs },
  exam: { color: colors.leaf, fontWeight: "600" },
  footer: { flexDirection: "row", alignItems: "center", gap: space.md, marginTop: "auto" },
  rating: { flexDirection: "row", alignItems: "center", gap: space.xs },
  spacer: { flex: 1 },
});
