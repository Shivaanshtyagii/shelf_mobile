import { api } from "@/lib/api";
import { ApiError, isUncertain } from "@/lib/errors";
import { scanFile, type ClientSignal } from "@/lib/moderation";
import { uploadFile, type Attachment, type Receipt } from "@/lib/uploads";
import { draftProblem, draftRequest, type Draft } from "./draft";
import type { Listing } from "./model";

export type SaveInput = {
  draft: Draft;
  original?: Listing;
  /** One PDF for notes, or photos for a marketplace item. Empty keeps what the listing already has. */
  files: Attachment[];
  removed?: boolean;
  publish: boolean;
};
export type SaveProgress = { label: string; detail?: string; fraction?: number };

/** Checks the words and the pictures, uploads the files, then saves the listing. `receipts` lets another try skip what already arrived. */
export async function saveListing({ draft, original, files, removed = false, publish }: SaveInput, receipts: Map<string, Receipt>, { signal, onProgress }: {
  signal?: AbortSignal; onProgress?: (progress: SaveProgress) => void;
} = {}): Promise<Listing> {
  const kept = removed ? null : original?.assetId ?? null;
  const problem = draftProblem(draft, { publish, attached: files.length > 0 || kept !== null });
  if (problem) throw new ApiError(400, problem);

  const ids: string[] = [], signals: ClientSignal[] = [];
  if (files.length) {
    onProgress?.({ label: "Checking the details" });
    await api("/listings/check-text", { method: "POST", signal, body: { title: draft.title.trim(), description: draft.description.trim() } });
    const nth = (index: number) => files.length > 1 ? `Photo ${index + 1} of ${files.length}` : undefined;
    // Every file is looked at before the first one leaves the phone.
    for (const [index, file] of files.entries()) {
      const receipt = receipts.get(file.uri) ?? {};
      receipts.set(file.uri, receipt);
      const label = "Looking for explicit content";
      onProgress?.({ label, detail: nth(index) });
      receipt.signal ??= await scanFile(file, { signal, onSample: (page, count) => onProgress?.({ label, detail: `Sample page ${page} of ${count}` }) });
      signals.push(receipt.signal);
    }
    const total = files.reduce((sum, file) => sum + file.size, 0);
    let before = 0;
    for (const [index, file] of files.entries()) {
      const receipt = receipts.get(file.uri)!;
      const detail = nth(index);
      ids.push(await uploadFile(file, receipt, {
        signal,
        onProgress: sent => onProgress?.({ label: "Uploading", detail, fraction: (before + sent) / total }),
        onChecking: () => onProgress?.({ label: "Checking the file", detail }),
      }));
      before += file.size;
    }
  }

  onProgress?.({ label: publish ? "Publishing" : "Saving" });
  const body = draftRequest(draft, {
    original, publish, assetId: ids[0] ?? kept,
    // Left out, the server keeps the photos a listing already has.
    extraPhotoIds: ids.length ? ids.slice(1) : undefined,
    signals,
  });
  try {
    return await api<Listing>(original ? "/listings/" + original.id : "/listings", { method: original ? "PUT" : "POST", signal, body, timeout: 60_000 });
  } catch (error) {
    // The revision stops an edit from being applied twice. Nothing stops a second new listing, so the member has to look first.
    if (!original && isUncertain(error)) throw new ApiError(504, "The connection dropped while saving. Check My listings before you try again, so it isn’t added twice.", "MAYBE_SAVED");
    throw error;
  }
}
