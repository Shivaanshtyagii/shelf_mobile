import { Directory, File, Paths } from "expo-file-system";
import type { Listing } from "@/features/listings/model";
import { api, isStorageLink, privateLink } from "./api";
import { apiUrl } from "./config";
import { ApiError, Cancelled } from "./errors";
import { accountSignal } from "./session";

function folder(name: string) {
  const directory = new Directory(Paths.cache, name);
  directory.create({ intermediates: true, idempotent: true });
  return directory;
}

/** Files only the member may see. Everything in here goes when they sign out. */
const privateFolder = "private";

export function clearPrivateFiles() {
  // The last two are where the system pickers leave copies of files chosen for an upload.
  for (const name of [privateFolder, "shared", "DocumentPicker", "ImagePicker"]) {
    const directory = new Directory(Paths.cache, name);
    if (directory.exists) directory.delete();
  }
}

function safeName(name: string, fallback: string) {
  return name.replace(/[^\p{L}\p{N} ._-]/gu, "").replace(/^\.+/, "").trim().slice(0, 80) || fallback;
}

/** Downloads beside the target first, so a dropped connection never leaves half a file that looks complete. */
async function fetchFile(url: string, target: File) {
  const partial = new File(target.parentDirectory, target.name + ".part");
  await File.downloadFileAsync(url, partial, { idempotent: true });
  await partial.move(target, { overwrite: true });
  return target.uri;
}

/** The same for a private file, dropped if its owner signs out while it is on its way. */
async function fetchPrivate(url: string, target: File) {
  const account = accountSignal();
  const uri = await fetchFile(url, target);
  if (account.aborted) {
    clearPrivateFiles();
    throw new Cancelled();
  }
  return uri;
}

/** The uploader's own file, straight from storage. The member's token stays with the API. */
async function ownedLink(assetId: string) {
  const { originalUrl } = await api<{ originalUrl: string | null }>("/documents/" + assetId);
  if (!originalUrl || !isStorageLink(originalUrl)) throw new ApiError(503, "This file is still being checked. Try again soon.");
  return originalUrl;
}

/**
 * The PDF to read, downloaded once per revision. Paid notes resolve to the five-page preview, except for their uploader.
 * The public routes get no token: it would follow the redirect to storage, which rejects it.
 */
export async function readableFile(note: Listing, owned = false) {
  if (owned && note.priceMinor > 0 && note.assetId) {
    const file = new File(folder(privateFolder), `${note.id}-${note.revision}.pdf`);
    return file.exists ? file.uri : fetchPrivate(await ownedLink(note.assetId), file);
  }
  const preview = note.priceMinor > 0;
  const file = new File(folder("notes"), `${note.id}-${note.revision}-${preview ? "preview" : "full"}.pdf`);
  return file.exists ? file.uri : fetchFile(`${apiUrl}/published/${note.id}/file?preview=${preview}`, file);
}

/** A copy named after the note, for the share sheet. The public route counts as a download for the uploader. */
export async function downloadedFile(note: Listing, owned = false) {
  const file = new File(folder("shared"), safeName(note.title, "ShelfHub note") + ".pdf");
  if (owned && note.priceMinor > 0 && note.assetId) return fetchPrivate(await ownedLink(note.assetId), file);
  return fetchFile(`${apiUrl}/notes/${note.id}/download`, file);
}

/** A file someone sent in a conversation. */
export async function messageFile(id: number, filename: string) {
  const link = await privateLink("/messages/files/" + id);
  return fetchPrivate(link, new File(folder(privateFolder), `${id}-${safeName(filename, "attachment")}`));
}
