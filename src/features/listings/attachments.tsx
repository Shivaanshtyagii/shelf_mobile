import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { count, fileSize } from "@/lib/format";
import { attachedPhotos, attachmentFile } from "@/lib/note-files";
import { photographItem, pickPdf, pickPhotos } from "@/lib/pick-files";
import { discard, type ScanPage } from "@/lib/photos-to-pdf";
import type { Attachment } from "@/lib/uploads";
import { Button, IconButton } from "@/ui/controls";
import { PhotoStrip, type Photo } from "@/ui/gallery";
import { Failure } from "@/ui/page";
import { PdfScreen } from "@/ui/pdf-screen";
import { Text } from "@/ui/text";
import { colors, radius, space } from "@/ui/theme";
import type { Listing } from "./model";
import { PhotoPages } from "./photo-pages";

export const maxPhotos = 12;

/**
 * The files of a listing: one PDF for notes, which can be made from photos, or up to twelve photos of an item.
 * Everything picked or made here is a copy in this app's cache. The form deletes them once they are uploaded, and the
 * next start deletes what is left. A clean-up in an effect would also run while a screen is only hidden.
 */
export function Attachments({ physical, files, onFiles, pages, onPages: setPages, kept, onRemoveKept, storage }: {
  physical: boolean; files: Attachment[]; onFiles: (files: Attachment[]) => void;
  /** The photos behind a PDF that was made here. */
  pages: ScanPage[]; onPages: (pages: ScanPage[]) => void;
  /** The listing whose own files are still in use. */
  kept?: Listing; onRemoveKept?: () => void; storage: boolean;
}) {
  const [editingPages, setEditingPages] = useState(false);
  const [preview, setPreview] = useState<{ title: string; file: Photo }>();

  const pick = useMutation({
    mutationFn: async (source: "pdf" | "photos" | "camera") => {
      if (source === "pdf") return { replace: true, chosen: [await pickPdf()].filter(file => file !== undefined) };
      return { replace: false, chosen: source === "camera" ? await photographItem() : await pickPhotos(maxPhotos - files.length) };
    },
    onSuccess: ({ replace, chosen }) => {
      if (!chosen.length) return;
      if (replace) setPages([]);
      onFiles(replace ? chosen : [...files, ...chosen]);
    },
  });

  function remove(file: Attachment) {
    onFiles(files.filter(other => other !== file));
    discard([file.uri]);
  }

  const [pdf] = physical ? [] : files;
  const madeHere = pdf && pages.length > 0;
  return (
    <View style={styles.group}>
      <Text variant="heading" accessibilityRole="header">{physical ? "Photos" : "PDF"}</Text>

      {physical && files.length > 0 && (
        <>
          <PhotoStrip photos={files.map(file => ({ key: file.uri, uri: file.uri }))} title="Your item" width={140} />
          {files.map((file, index) => (
            <View key={file.uri} style={styles.file}>
              <View style={styles.text}><Text variant="label" numberOfLines={1}>{index ? `Photo ${index + 1}` : "Cover photo"}</Text><Text variant="meta">{fileSize(file.size)}</Text></View>
              <IconButton name="close" label={`Remove photo ${index + 1}`} color={colors.muted} onPress={() => remove(file)} />
            </View>
          ))}
        </>
      )}

      {pdf && (
        <View style={styles.file}>
          <View style={styles.text}>
            <Text variant="label" numberOfLines={1}>{pdf.name}</Text>
            <Text variant="meta">{[pdf.pages && count(pdf.pages, "page"), fileSize(pdf.size)].filter(Boolean).join(", ")}</Text>
          </View>
          <Button title="Preview" quiet onPress={() => setPreview({ title: pdf.name, file: { key: pdf.uri, uri: pdf.uri } })} />
          <IconButton name="close" label={`Remove ${pdf.name}`} color={colors.muted} onPress={() => remove(pdf)} />
        </View>
      )}

      {kept && (physical ? (
        <>
          <PhotoStrip photos={attachedPhotos(kept)} title={kept.title} width={140} />
          <Text variant="meta">New photos replace the current ones.</Text>
          {onRemoveKept && <Button title="Remove the current photos" quiet onPress={onRemoveKept} />}
        </>
      ) : (
        <View style={styles.file}>
          <Text style={styles.text}>Keeping the current PDF</Text>
          <Button title="Preview" quiet onPress={() => setPreview({ title: kept.title, file: { key: `${kept.id}-${kept.revision}`, load: () => attachmentFile(kept) } })} />
          {onRemoveKept && <IconButton name="close" label="Remove the current PDF" color={colors.muted} onPress={onRemoveKept} />}
        </View>
      ))}

      <Failure error={pick.error} />
      {!storage ? <Text>Uploads are unavailable right now. You can save the details as a draft.</Text> : (
        <View style={styles.sources}>
          {physical ? files.length < maxPhotos && (
            <>
              <Button title={files.length ? "Add photos" : "Choose photos"} icon="photo" quiet busy={pick.isPending && pick.variables === "photos"} disabled={pick.isPending} onPress={() => pick.mutate("photos")} />
              <Button title="Camera" icon="camera" quiet disabled={pick.isPending} onPress={() => pick.mutate("camera")} />
            </>
          ) : (
            <>
              <Button title={pdf || kept ? "Choose another PDF" : "Choose a PDF"} quiet busy={pick.isPending} onPress={() => pick.mutate("pdf")} />
              <Button title={madeHere ? "Edit pages" : "Photos to PDF"} icon="camera" quiet disabled={pick.isPending} onPress={() => setEditingPages(true)} />
            </>
          )}
        </View>
      )}
      <Text variant="meta">{physical ? `Up to ${maxPhotos} JPEG or PNG photos, 8 MB each. They’re checked before your item appears.` : "One PDF, up to 200 pages and 256 MB. It’s checked before it goes live."}</Text>

      {editingPages && (
        <PhotoPages pages={pages} onClose={() => setEditingPages(false)}
          onChange={setPages}
          onDone={made => {
            if (pdf) discard([pdf.uri]);
            onFiles([made]);
            setEditingPages(false);
            setPreview({ title: made.name, file: { key: made.uri, uri: made.uri } });
          }} />
      )}
      {preview && <PdfScreen {...preview} onClose={() => setPreview(undefined)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.md },
  file: { flexDirection: "row", alignItems: "center", gap: space.xs, minHeight: 56, paddingLeft: 14, paddingVertical: 3, borderRadius: radius.control, borderCurve: "continuous", backgroundColor: colors.sunken },
  text: { flex: 1 },
  sources: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
});
