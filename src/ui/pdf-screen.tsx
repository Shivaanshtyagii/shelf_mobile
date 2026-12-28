import { useMutation, useQuery } from "@tanstack/react-query";
import { message } from "@/lib/errors";
import { printPdf } from "@/lib/print-pdf";
import { IconButton } from "./controls";
import { Notice, showToast } from "./feedback";
import type { Photo } from "./gallery";
import { PdfLoading, PdfView } from "./pdf-view";
import { FullScreen } from "./sheet";

/** A PDF over the current screen. It is either on this phone already, or fetched with the member's permission. */
export function PdfScreen({ title, file: { key, uri, load }, onClose }: { title: string; file: Photo; onClose: () => void }) {
  const found = useQuery({ queryKey: ["pdf", key], enabled: !uri && !!load, gcTime: 0, retry: 1, queryFn: ({ signal }) => load!(signal) });
  const source = uri ?? found.data;
  const print = useMutation({ mutationFn: printPdf, onError: error => showToast(message(error)) });
  return (
    <FullScreen title={title} onClose={onClose} actions={source && <IconButton name="print" label="Print" onPress={() => { if (!print.isPending) print.mutate(source); }} />}>
      {source ? <PdfView uri={source} />
        : found.isError ? <Notice title="This PDF didn’t open" action="Try again" onAction={() => void found.refetch()}>{message(found.error)}</Notice>
        : <PdfLoading />}
    </FullScreen>
  );
}
