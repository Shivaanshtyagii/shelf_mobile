import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import type { Card } from "@/features/listings/model";
import { apiUrl } from "@/lib/config";
import { Text } from "@/ui/text";
import { colors, fonts, radius } from "@/ui/theme";

const papers = [colors.sheet, "#DCE8DF", "#F3EACF"];

/** Covers are drawn at the proportions of a sheet of paper. */
export const coverHeight = (width: number) => Math.round(width * 1.36);

/**
 * The first page of a note as a small sheet of paper. The server makes these covers (256px on the long edge),
 * so lists never open a PDF. The ruled sheet underneath shows while a cover loads or when there is none.
 */
export function Cover({ note, width }: { note: Pick<Card, "id" | "title" | "scope">; width: number }) {
  const height = coverHeight(width);
  return (
    <View style={[styles.sheet, { width, height, backgroundColor: papers[note.title.length % papers.length] }]} accessible={false}>
      <Text allowFontScaling={false} numberOfLines={3} style={[styles.title, { fontSize: width * 0.105, lineHeight: width * 0.14 }]}>
        {note.title}
      </Text>
      {[0.9, 0.74, 0.84, 0.56].map(line => <View key={line} style={[styles.rule, { width: `${line * 100}%` }]} />)}
      {note.scope === "EXPLORE" && (
        <Image source={`${apiUrl}/explore/${note.id}/preview?cover=true`} recyclingKey={note.id} style={StyleSheet.absoluteFill}
          contentFit="cover" contentPosition="top" cachePolicy="disk" transition={{ duration: 150, skipOnCacheHit: "all" }} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    padding: "9%", gap: "4%", overflow: "hidden", borderRadius: radius.sheet, borderCurve: "continuous",
    boxShadow: "0 0 0 0.5px rgba(23, 39, 39, 0.14), 0 2px 6px rgba(23, 39, 39, 0.10)",
  },
  title: { fontFamily: fonts.serifBold, marginBottom: "3%" },
  rule: { height: 1, backgroundColor: "rgba(23, 39, 39, 0.16)" },
});
