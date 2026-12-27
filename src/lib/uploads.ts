import { accountSignal } from "./session";
import { maxDocumentBytes, partBytes, validPdfPlan, type UploadPlan as Plan } from "./storage-plan";
import { File, FileMode, UploadType } from "expo-file-system";
import { AppState } from "react-native";
import { api, isStorageLink, readAnswer, withToken } from "./api";
import { apiUrl } from "./config";
import { ApiError, Cancelled, isUncertain } from "./errors";
import { limited, pause } from "./request";

// The server's own limits: AssetService, AssetProperties and the website's upload-file.ts.
export const limits = { photo: 8_000_000, form: 8 * 1024 ** 2, part: partBytes, document: maxDocumentBytes, messagePdf: 25_000_000 } as const;

/** What the server takes as a file. */
export const attachmentTypes = ["application/pdf", "image/jpeg", "image/png"] as const;
export type Attachment = { uri: string; name: string; size: number; type: (typeof attachmentTypes)[number] };
export type ClientSignal = { sampledPages: number[]; clientFlagHint: boolean; scannerVersion: string };

/** This app has no image classifier. For photos it says so, and the server sends them to a person to check. */
export const unscannedPhoto: ClientSignal = { sampledPages: [], clientFlagHint: true, scannerVersion: "mobile-none" };

/** What already reached the server, so trying again continues instead of starting over. */
export type Receipt = { documentId?: string; etags?: string[]; sent?: boolean; assetId?: string };

export type UploadEvents = {
  signal?: AbortSignal;
  onProgress?: (sent: number, total: number) => void;
  onChecking?: () => void;
};

// A form can retain a completed or failed receipt after the user leaves the account.
const receiptOwners = new WeakMap<Receipt, AbortSignal>();

function resetReceipt(receipt: Receipt) {
  delete receipt.documentId;
  delete receipt.etags;
  delete receipt.sent;
  delete receipt.assetId;
}

/** Small files go through the API in one form. Larger PDFs go to private storage in parts. Answers with the asset's id. */
export async function uploadFile(file: Attachment, receipt: Receipt, events: UploadEvents = {}): Promise<string> {
  // Signed PUTs do not go through withToken. Keep them bound to the account
  // that requested the plan, including waits between parts and retries.
  const account = accountSignal();
  const transfer = new AbortController();
  const stop = () => transfer.abort();
  if (events.signal?.aborted || account.aborted) throw new Cancelled();
  events.signal?.addEventListener("abort", stop);
  account.addEventListener("abort", stop);
  const previous = receiptOwners.get(receipt);
  if (previous && previous !== account) resetReceipt(receipt);
  receiptOwners.set(receipt, account);
  try {
    return await transferFile(file, receipt, { ...events, signal: transfer.signal });
  } finally {
    account.removeEventListener("abort", stop);
    events.signal?.removeEventListener("abort", stop);
    if (account.aborted && receiptOwners.get(receipt) === account) resetReceipt(receipt);
  }
}

async function transferFile(file: Attachment, receipt: Receipt, events: UploadEvents): Promise<string> {
  if (receipt.assetId) return receipt.assetId;
  const source = new File(file.uri);
  if (!source.exists || source.size !== file.size || !file.size) throw new ApiError(400, "That file moved or changed. Choose it again.", "FILE_CHANGED");
  const pdf = file.type === "application/pdf";
  if (file.size > (pdf ? limits.document : limits.photo)) throw new ApiError(400, pdf ? "Choose a PDF up to 256 MB." : "Choose a photo up to 8 MB.");
  receipt.assetId = !pdf || file.size <= limits.form
    ? await uploadForm(source, file, events)
    : await uploadDocument(source, file.size, receipt, events);
  return receipt.assetId;
}

/** One multipart form, for listings and for message attachments up to the server's 25 MB. */
export async function uploadForm(source: File, file: Attachment, events: UploadEvents) {
  const kind = file.type === "application/pdf" ? "PDF" : "PHOTO";
  const asset = await sendForm("/assets?kind=" + kind, source, file, events, kind === "PHOTO" ? { clientModerationSignals: JSON.stringify(unscannedPhoto) } : undefined) as { id?: string } | undefined;
  if (!asset?.id) throw new ApiError(502, "The upload wasn’t confirmed. Try again.");
  return asset.id;
}

/** Posts one file to our own API, with progress. Signed storage links go through putPart instead. */
export async function sendForm(path: string, source: File, file: Attachment, { signal, onProgress, onChecking }: UploadEvents, parameters?: Record<string, string>) {
  const result = await withToken({ signal, timeout: 5 * 60_000 }, (token, signal) => source.upload(apiUrl + path, {
    httpMethod: "POST", uploadType: UploadType.MULTIPART, fieldName: "file", mimeType: file.type, signal,
    headers: { Accept: "application/json", ...(token && { Authorization: "Bearer " + token }) },
    parameters,
    onProgress: ({ bytesSent, totalBytes }) => {
      onProgress?.(Math.min(bytesSent, file.size), file.size);
      // The answer comes only after the malware scan, which can outlast the transfer.
      if (totalBytes > 0 && bytesSent >= totalBytes) onChecking?.();
    },
  }), result => result.status);
  const type = Object.entries(result.headers).find(([name]) => name.toLowerCase() === "content-type")?.[1] ?? "";
  return readAnswer(result.status, type, result.body);
}

async function uploadDocument(source: File, size: number, receipt: Receipt, events: UploadEvents) {
  const { signal } = events;
  if (!receipt.documentId) {
    const { id } = await api<{ id: string }>("/documents", {
      method: "POST", signal, body: { type: "PDF", files: [{ mimeType: "application/pdf", sizeBytes: size }] },
    });
    receipt.documentId = id;
  }
  const path = "/documents/" + receipt.documentId;
  try {
    if (!receipt.sent) {
      const etags = await sendParts(source, size, path + "/uploads/1", receipt, events);
      events.onChecking?.();
      // The server answers a repeated completion with the same result.
      await retrying(() => api(path + "/uploads/1/complete", { method: "POST", signal, body: { etags }, timeout: 60_000 }), signal);
      receipt.sent = true;
    }
    events.onChecking?.();
    await waitUntilChecked(path, signal);
    return receipt.documentId!;
  } catch (error) {
    // The server refused or lost this document, so another try has to begin with a new one.
    if (error instanceof ApiError && (error.code === "REJECTED" || [400, 404, 409].includes(error.status))) {
      receipt.documentId = receipt.etags = receipt.sent = undefined;
    }
    throw error;
  }
}

export function checkPlan(plan: Plan, size: number) {
  if (!validPdfPlan(plan, size, isStorageLink)) throw new ApiError(502, "Storage sent an upload plan the app can’t use. Try again.");
}

async function sendParts(source: File, size: number, input: string, receipt: Receipt, { signal, onProgress }: UploadEvents) {
  // Every part arrived last time and only the confirmation was lost.
  if (receipt.etags?.length === Math.ceil(size / limits.part)) return receipt.etags;
  const askForPlan = async () => {
    const plan = await api<Plan>(input + "/urls", { method: "POST", signal });
    checkPlan(plan, size);
    return { ...plan, staleAt: Date.now() + (plan.expiresInSeconds - Math.min(60, plan.expiresInSeconds / 2)) * 1000 };
  };
  let plan = await askForPlan();
  const etags = receipt.etags ??= [];
  const handle = source.open(FileMode.ReadOnly);
  try {
    // Receipts from an earlier try stay valid, because the server signs the same multipart upload again.
    for (let index = plan.multipart ? etags.length : 0; index < plan.targets.length; index++) {
      onProgress?.(plan.targets[index].offset, size);
      if (signal?.aborted) throw new Cancelled();
      let etag: string | null = null;
      for (let attempt = 0; ; attempt++) {
        if (Date.now() > plan.staleAt) plan = await askForPlan();
        const target = plan.targets[index];
        // One part in memory at a time, so a 256 MB file needs 8 MB.
        handle.offset = target.offset;
        const bytes = await handle.readBytes(target.sizeBytes);
        if (bytes.length !== target.sizeBytes) throw new ApiError(400, "That file moved or changed. Choose it again.", "FILE_CHANGED");
        const answer = await putPart(target.url, bytes, plan.multipart ? undefined : "application/pdf", signal);
        if (answer.ok) {
          etag = answer.etag;
          break;
        }
        // The member's own cancel throws. What is left is a dropped connection, a busy store or an expired link.
        if (attempt === 2) throw new ApiError(502, "The upload was interrupted. Try again to continue from where it stopped.", "INTERRUPTED");
        if (answer.status === 403) plan = await askForPlan();
        else await pause(1000 * 2 ** attempt, signal);
      }
      if (plan.multipart) {
        if (!etag) throw new ApiError(502, "Storage didn’t confirm part of the file. Try again later.", "NO_ETAG");
        etags.push(etag);
      }
    }
  } finally {
    handle.close();
  }
  onProgress?.(size, size);
  return plan.multipart ? etags : [];
}

/** The signed link is the only permission here. Never add the member's token, a cookie or an extra header. */
async function putPart(url: string, bytes: Uint8Array<ArrayBuffer>, contentType: string | undefined, signal?: AbortSignal) {
  try {
    return await limited({ signal, timeout: 3 * 60_000 }, async signal => {
      const response = await fetch(url, {
        method: "PUT", body: bytes, signal, credentials: "omit", redirect: "error", headers: contentType ? { "Content-Type": contentType } : {},
      });
      return { ok: response.ok, status: response.status, etag: response.headers.get("etag") };
    });
  } catch (error) {
    if (error instanceof Cancelled) throw error;
    return { ok: false, status: 0, etag: null };
  }
}

async function retrying<T>(work: () => Promise<T>, signal?: AbortSignal) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await work();
    } catch (error) {
      if (attempt === 2 || !isUncertain(error)) throw error;
      await pause(1000 * 2 ** attempt, signal);
    }
  }
}

/** Resolves once the app is in front again, so a hidden app never keeps the database awake. */
async function untilActive(signal?: AbortSignal) {
  while (AppState.currentState !== "active") await pause(1000, signal);
}

async function waitUntilChecked(path: string, signal?: AbortSignal) {
  let failures = 0;
  // About ten minutes at five seconds each, less than the website allows.
  for (let attempt = 0; attempt < 120; attempt++) {
    await untilActive(signal);
    try {
      const document = await api<{ status: string; errorReason?: string | null }>(path, { signal });
      failures = 0;
      if (document.status === "READY") return;
      if (document.status === "FAILED") throw new ApiError(422, document.errorReason ?? "This PDF couldn’t be processed. Try another file.", "REJECTED");
    } catch (error) {
      if (!isUncertain(error) || ++failures === 3) throw error;
    }
    await pause(Math.min(5000, 1000 + attempt * 500), signal);
  }
  throw new ApiError(504, "This PDF is still being checked. Try again in a few minutes to continue.", "CHECKING");
}
