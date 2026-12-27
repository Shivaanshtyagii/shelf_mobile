import { isRunningInExpoGo } from "expo";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import type PdfRenderer from "react-native-pdf-renderer";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { sharePdf } from "@/lib/share-pdf";
import { Notice } from "./feedback";
import { Text } from "./text";
import { colors, radius, space } from "./theme";

// Expo Go has no native PDF view, and importing one there throws.
const NativePdf = isRunningInExpoGo()
  ? undefined
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- a static import would load it in Expo Go too
  : (require("react-native-pdf-renderer") as { default: typeof PdfRenderer }).default;

/** On Android the viewer takes a path as it is on disk, so a space in a file's name has to be a space again. iOS takes the address. */
function plainPath(uri: string) {
  if (process.env.EXPO_OS === "ios") return uri;
  try {
    return decodeURIComponent(uri);
  } catch {
    return uri;
  }
}

/** Every page of a PDF that is on this phone, to scroll and zoom. */
export function PdfView({ uri }: { uri: string }) {
  const { bottom } = useSafeAreaInsets();
  const [page, setPage] = useState<{ current: number; total: number }>();
  const [unreadable, setUnreadable] = useState(false);
  if (!NativePdf) {
    return (
      <Notice title="The PDF is ready" action="Open in another app" onAction={() => void sharePdf(uri)}>
        Expo Go can’t show PDFs. The ShelfHub app opens them right here.
      </Notice>
    );
  }
  if (unreadable) {
    return <Notice title="This PDF didn’t open" action="Try again" onAction={() => setUnreadable(false)}>The file may be damaged or locked with a password.</Notice>;
  }
  return (
    <>
      <NativePdf style={styles.pdf} source={plainPath(uri)} distanceBetweenPages={12} maxZoom={5}
        onPageChange={(current, total) => setPage({ current: current + 1, total })} onError={() => setUnreadable(true)} />
      {page && page.total > 1 && (
        <View style={[styles.page, { bottom: bottom + space.lg }]} pointerEvents="none">
          <Text variant="label" color={colors.paper} style={styles.number}>{page.current} of {page.total}</Text>
        </View>
      )}
    </>
  );
}

export function PdfLoading() {
  return <View style={styles.loading}><ActivityIndicator color={colors.shelf} /><Text variant="meta">Opening the PDF</Text></View>;
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.md },
  pdf: { flex: 1, backgroundColor: colors.sunken },
  page: { position: "absolute", alignSelf: "center", paddingVertical: 6, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: "rgba(23, 39, 39, 0.82)" },
  number: { fontSize: 14, fontVariant: ["tabular-nums"] },
});
