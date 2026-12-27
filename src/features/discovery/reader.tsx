import { useQuery } from "@tanstack/react-query";
import { isRunningInExpoGo } from "expo";
import { Stack } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type PdfRenderer from "react-native-pdf-renderer";
import { message } from "@/lib/errors";
import { readableFile } from "@/lib/note-files";
import { sharePdf } from "@/lib/share-pdf";
import { Notice } from "@/ui/feedback";
import { Text } from "@/ui/text";
import { colors, radius, space } from "@/ui/theme";
import { useNote } from "./data";

// Expo Go has no native PDF view, and importing one there throws.
const PdfView = isRunningInExpoGo()
  ? undefined
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- a static import would load it in Expo Go too
  : (require("react-native-pdf-renderer") as { default: typeof PdfRenderer }).default;

export function Reader({ id }: { id: string }) {
  const detail = useNote(id);
  const note = detail.data?.note;
  const owned = detail.data?.owned ?? false;
  const { bottom } = useSafeAreaInsets();
  const [page, setPage] = useState<{ current: number; total: number }>();
  const [unreadable, setUnreadable] = useState(false);
  const file = useQuery({
    // The system may clear cached files at any time, so check the disk on every visit.
    queryKey: ["file", id, note?.revision, owned], enabled: !!note, gcTime: 0, retry: 1,
    queryFn: () => readableFile(note!, owned),
  });
  // Opened straight from a link, the note itself can fail before there is any file to ask for.
  const failed = detail.isLoadingError ? detail : file;

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: note?.title ?? "" }} />
      {failed.isError || unreadable ? (
        <Notice title="This PDF didn’t open" action="Try again" onAction={() => { setUnreadable(false); void failed.refetch(); }}>
          {unreadable ? "The file may be damaged or locked with a password." : message(failed.error)}
        </Notice>
      ) : !file.data ? (
        <View style={styles.loading}><ActivityIndicator color={colors.shelf} /><Text variant="meta">Opening the PDF</Text></View>
      ) : !PdfView ? (
        <Notice title="The PDF is ready" action="Open in another app"
          onAction={() => void sharePdf(file.data)}>
          Expo Go can’t show PDFs. The ShelfHub app opens them right here.
        </Notice>
      ) : (
        <>
          <PdfView style={styles.pdf} source={file.data} distanceBetweenPages={12} maxZoom={5}
            onPageChange={(current, total) => setPage({ current: current + 1, total })} onError={() => setUnreadable(true)} />
          {page && page.total > 1 && (
            <View style={[styles.page, { bottom: bottom + space.lg }]} pointerEvents="none">
              <Text variant="label" color={colors.paper} style={styles.number}>{page.current} of {page.total}</Text>
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sunken },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.md },
  pdf: { flex: 1, backgroundColor: colors.sunken },
  page: { position: "absolute", alignSelf: "center", paddingVertical: 6, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: "rgba(23, 39, 39, 0.82)" },
  number: { fontSize: 14, fontVariant: ["tabular-nums"] },
});
