import { useMutation, useQuery } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StyleSheet, View } from "react-native";
import { message } from "@/lib/errors";
import { printableFile, readableFile } from "@/lib/note-files";
import { printPdf } from "@/lib/print-pdf";
import { IconButton } from "@/ui/controls";
import { Notice, showToast } from "@/ui/feedback";
import { PdfLoading, PdfView } from "@/ui/pdf-view";
import { colors } from "@/ui/theme";
import { useNote } from "./data";

export function Reader({ id }: { id: string }) {
  const detail = useNote(id);
  const note = detail.data?.note;
  const owned = detail.data?.owned ?? false;
  const file = useQuery({
    // The system may clear cached files at any time, so check the disk on every visit.
    queryKey: ["file", id, note?.revision, owned], enabled: !!note, gcTime: 0, retry: 1,
    queryFn: () => readableFile(note!, owned),
  });
  // Opened straight from a link, the note itself can fail before there is any file to ask for.
  const failed = detail.isLoadingError ? detail : file;

  // Free notes print in full. A paid one prints the same pages it shows.
  const print = useMutation({
    mutationFn: async () => printPdf(await printableFile(note!, owned)),
    onError: error => showToast(message(error)),
  });

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{
        title: note?.title ?? "",
        headerRight: () => file.data && <IconButton name="print" label="Print" onPress={() => { if (!print.isPending) print.mutate(); }} />,
      }} />
      {failed.isError ? <Notice title="This PDF didn’t open" action="Try again" onAction={() => void failed.refetch()}>{message(failed.error)}</Notice>
        : file.data ? <PdfView uri={file.data} /> : <PdfLoading />}
    </View>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: colors.sunken } });
