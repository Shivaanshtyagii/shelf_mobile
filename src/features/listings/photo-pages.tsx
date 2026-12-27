import { useMutation } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import { Alert, FlatList, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { message } from "@/lib/errors";
import { count } from "@/lib/format";
import { photographPage, pickPages } from "@/lib/pick-files";
import { discard, maxPages, photosToPdf, type ScanPage } from "@/lib/photos-to-pdf";
import type { Attachment } from "@/lib/uploads";
import { Button, IconButton } from "@/ui/controls";
import { Notice, showToast } from "@/ui/feedback";
import { Failure } from "@/ui/page";
import { FullScreen } from "@/ui/sheet";
import { Text } from "@/ui/text";
import { colors, gutter, radius, space } from "@/ui/theme";
import { moved, turned } from "./pages";

/** Puts photos in order and makes one PDF of them. The pages stay with the form, so they can be changed again. */
export function PhotoPages({ pages, onChange, onDone, onClose }: {
  pages: ScanPage[]; onChange: (pages: ScanPage[]) => void; onDone: (pdf: Attachment) => void; onClose: () => void;
}) {
  const { width } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const [progress, setProgress] = useState<{ page: number; total: number }>();
  const running = useRef<AbortController>(null);
  useEffect(() => () => running.current?.abort(), []);

  const add = useMutation({
    mutationFn: (source: "camera" | "gallery") => source === "camera" ? photographPage() : pickPages(maxPages - pages.length),
    onSuccess: chosen => { if (chosen.length) onChange([...pages, ...chosen]); },
    onError: error => showToast(message(error)),
  });
  const make = useMutation({
    mutationFn: () => {
      running.current = new AbortController();
      return photosToPdf(pages, { signal: running.current.signal, onPage: (page, total) => setProgress({ page, total }) });
    },
    onSuccess: onDone,
    onSettled: () => setProgress(undefined),
  });
  const busy = make.isPending;
  const full = pages.length >= maxPages;

  function close() {
    running.current?.abort();
    onClose();
  }

  function remove(page: ScanPage) {
    discard([page.uri]);
    onChange(pages.filter(other => other !== page));
  }

  function clear() {
    Alert.alert(`Remove ${count(pages.length, "page")}?`, "The photos in your gallery stay where they are.", [
      { text: "Keep them", style: "cancel" },
      { text: "Remove all", style: "destructive", onPress: () => { discard(pages.map(page => page.uri)); onChange([]); } },
    ]);
  }

  const columns = width >= 680 ? 4 : 2;
  const cell = (Math.min(width, 900) - gutter * 2 - space.md * (columns - 1)) / columns;
  return (
    <FullScreen title={pages.length ? count(pages.length, "page") : "Photos to PDF"} onClose={close}
      actions={pages.length > 1 && !busy && <Button title="Clear" quiet onPress={clear} />}>
      <FlatList key={columns} data={pages} keyExtractor={page => page.id} numColumns={columns} extraData={busy} columnWrapperStyle={styles.row} contentContainerStyle={styles.pages}
        ListEmptyComponent={<Notice title="Add your pages">Photograph your notes, or choose photos you already have. You can turn and reorder them here.</Notice>}
        renderItem={({ item, index }) => (
          <View style={[styles.page, { width: cell }]} pointerEvents={busy ? "none" : "auto"}>
            <View style={[styles.sheet, { height: cell * 1.3 }]}>
              <Image source={item.uri} style={[{ width: item.turns % 2 ? cell * 1.3 : cell, height: item.turns % 2 ? cell : cell * 1.3 }, { transform: [{ rotate: `${item.turns * 90}deg` }] }]}
                contentFit="contain" cachePolicy="memory" recyclingKey={item.id} accessibilityLabel={`Page ${index + 1}`} />
              <View style={styles.number}><Text variant="label" color={colors.paper} style={styles.digits}>{index + 1}</Text></View>
            </View>
            <View style={styles.tools}>
              <IconButton name="back" label={`Move page ${index + 1} earlier`} color={index ? colors.ink : colors.sage} onPress={() => onChange(moved(pages, index, index - 1))} />
              <IconButton name="turn" label={`Turn page ${index + 1}`} onPress={() => onChange(turned(pages, index))} />
              <IconButton name="close" label={`Remove page ${index + 1}`} onPress={() => remove(item)} />
              <IconButton name="forward" label={`Move page ${index + 1} later`} color={index < pages.length - 1 ? colors.ink : colors.sage} onPress={() => onChange(moved(pages, index, index + 1))} />
            </View>
          </View>
        )} />
      <View style={[styles.dock, { paddingBottom: bottom + space.md }]}>
        <Failure error={make.error} />
        {busy ? (
          <View style={styles.progress} accessibilityLiveRegion="polite">
            <Text variant="label" style={styles.fill}>{progress ? `Making page ${progress.page} of ${progress.total}` : "Making the PDF"}</Text>
            <Button title="Cancel" quiet onPress={() => running.current?.abort()} />
          </View>
        ) : (
          <>
            <View style={styles.sources}>
              <View style={styles.fill}><Button title="Camera" icon="camera" quiet disabled={full || add.isPending} onPress={() => add.mutate("camera")} /></View>
              <View style={styles.fill}><Button title="Photos" icon="photo" quiet disabled={full || add.isPending} onPress={() => add.mutate("gallery")} /></View>
            </View>
            {pages.length > 0 && <Button title="Make the PDF" onPress={() => make.mutate()} />}
          </>
        )}
      </View>
    </FullScreen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pages: { width: "100%", maxWidth: 900, alignSelf: "center", padding: gutter, gap: space.lg, flexGrow: 1 },
  row: { gap: space.md },
  page: { gap: space.xs },
  sheet: { alignItems: "center", justifyContent: "center", overflow: "hidden", borderRadius: radius.sheet, backgroundColor: colors.sunken },
  number: { position: "absolute", left: space.sm, top: space.sm, minWidth: 26, alignItems: "center", paddingHorizontal: space.sm, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: "rgba(23, 39, 39, 0.82)" },
  digits: { fontSize: 13, fontVariant: ["tabular-nums"] },
  tools: { flexDirection: "row", justifyContent: "space-between" },
  dock: { gap: space.md, padding: gutter, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line, backgroundColor: colors.paper },
  sources: { flexDirection: "row", gap: space.md },
  progress: { flexDirection: "row", alignItems: "center", gap: space.md },
});
