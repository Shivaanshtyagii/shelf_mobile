import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import type { Card } from "@/features/listings/model";
import { apiUrl } from "@/lib/config";
import { usePrivateImage } from "@/lib/private-image";
import { Text } from "@/ui/text";
import { colors, fonts, radius } from "@/ui/theme";

const papers = [colors.sheet, "#DCE8DF", "#F3EACF"];

/** `unpublished` is for a listing that has no public cover yet. */
type CoverNote = Pick<Card, "id" | "title" | "scope"> & { publishedAt?: string | null; unpublished?: boolean };

/** Covers are drawn at the proportions of a sheet of paper. */
export const coverHeight = (width: number) => Math.round(width * 1.36);

/**
 * The first page of a note as a small sheet of paper. The server makes these covers (256px on the long edge),
 * so lists never open a PDF. The ruled sheet underneath shows while a cover loads or when there is none.
 * College materials show their cover to members only. Publishing an edit changes `publishedAt`, which fetches a new one.
 */
export function Cover({ note, width }: { note: CoverNote; width: number }) {
  const height = coverHeight(width);
  const version = `${note.id}-${Date.parse(note.publishedAt ?? "") || 0}`;
  const campus = usePrivateImage(note.scope === "CAMPUS_MATERIALS" && !note.unpublished
    ? { path: `/campus/${note.id}/preview?cover=true`, name: "cover-" + version } : undefined);
  const source = note.unpublished ? undefined
    : note.scope === "EXPLORE" ? { uri: `${apiUrl}/explore/${note.id}/preview?cover=true`, cacheKey: "cover-" + version } : campus.uri;
  return (
    // Sized from the cover itself. A percentage would be measured from whatever holds it.
    <View style={[styles.sheet, { width, height, padding: width * 0.09, gap: width * 0.04, backgroundColor: papers[note.title.length % papers.length] }]} accessible={false}>
      <Text allowFontScaling={false} numberOfLines={3} style={[styles.title, { fontSize: width * 0.105, lineHeight: width * 0.14 }]}>
        {note.title}
      </Text>
      {[0.9, 0.74, 0.84, 0.56].map(line => <View key={line} style={[styles.rule, { width: `${line * 100}%` }]} />)}
      {source && (
        <Image source={source} recyclingKey={version} style={StyleSheet.absoluteFill} onError={note.scope === "CAMPUS_MATERIALS" ? campus.onError : undefined}
          contentFit="cover" contentPosition="top" cachePolicy={note.scope === "EXPLORE" ? "disk" : "memory"} transition={{ duration: 150, skipOnCacheHit: "all" }} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    overflow: "hidden", borderRadius: radius.sheet, borderCurve: "continuous",
    boxShadow: "0 0 0 0.5px rgba(23, 39, 39, 0.14), 0 2px 6px rgba(23, 39, 39, 0.10)",
  },
  title: { fontFamily: fonts.serifBold, marginBottom: "3%" },
  rule: { height: 1, backgroundColor: "rgba(23, 39, 39, 0.16)" },
});
