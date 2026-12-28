import { Directory, File, Paths } from "expo-file-system";
import type { Card, Listing } from "@/features/listings/model";
import { api, isStorageLink, privateLink } from "./api";
import { apiUrl } from "./config";
import { ApiError, Cancelled } from "./errors";
import { drawPage } from "./pdf";
import { accountSignal } from "./session";

function folder(name: string) {
  const directory = new Directory(Paths.cache, name);
  directory.create({ intermediates: true, idempotent: true });
  return directory;
}

/** Files only the member may see. Everything in here goes when they sign out. */
const privateFolder = "private";
/** PDFs made from photos, until they are uploaded. */
export const scansFolder = "scans";

/** Where the system pickers, the photo editor and this app leave copies of files chosen for an upload. */
const uploadFolders = [scansFolder, "pages", "DocumentPicker", "ImagePicker", "ImageManipulator"];

function remove(names: string[]) {
  for (const name of names) {
    const directory = new Directory(Paths.cache, name);
    if (directory.exists) directory.delete();
  }
}

export function clearPrivateFiles() {
  // Work for the session that ended finishes on its own and keeps nothing. The next one must not wait for it.
  running.clear();
  remove([privateFolder, "shared", ...uploadFolders]);
}

/** For a fresh start of the app, when no form can still be using them. Closing it in the middle of an upload leaves some. */
export function clearLeftovers() {
  try {
    remove(uploadFolders);
  } catch {
    // They are only copies in the cache, and the next start tries again.
  }
}

export function safeName(name: string, fallback: string) {
  return name.replace(/[^\p{L}\p{N} ._-]/gu, "").replace(/^\.+/, "").trim().slice(0, 80) || fallback;
}

/** Files being made right now, by their place on the phone. Everyone who wants one waits for the same work. */
const running = new Map<string, Promise<string>>();
let attempts = 0;

/**
 * Makes `target` once, however many ask for it. `write` fills a file beside it that only this attempt uses, so nobody
 * ever sees half a file. With `account`, the file belongs to a session and is dropped if that ends on the way.
 */
function make(target: File, write: (partial: File) => Promise<unknown>, { account, again = false }: { account?: AbortSignal; again?: boolean } = {}) {
  const { uri } = target;
  const current = running.get(uri);
  if (current) return current;
  if (!again && target.exists) return Promise.resolve(uri);
  const place = async () => {
    const name = `${target.name}.${++attempts}.part`, directory = target.parentDirectory;
    try {
      const partial = new File(directory, name);
      await write(partial);
      if (account?.aborted) throw new Cancelled();
      await partial.move(target, { overwrite: true });
      return uri;
    } catch (error) {
      const left = new File(directory, name);
      if (left.exists) left.delete();
      throw account?.aborted ? new Cancelled() : error;
    }
  };
  const work = place().finally(() => { if (running.get(uri) === work) running.delete(uri); });
  running.set(uri, work);
  return work;
}

const download = (url: string, partial: File, signal?: AbortSignal) => File.downloadFileAsync(url, partial, { idempotent: true, signal });

/** A copy for another app or the print screen, under a name people recognise. Its own folder keeps files with the same name apart. */
function exported(key: string, name: string) {
  return new File(folder("shared/" + key.replace(/[^\w.-]/g, "")), name);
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
  const variant = variantOf(note, owned), account = accountSignal();
  if (variant === "own") {
    return make(new File(folder(privateFolder), `${note.id}-${note.revision}.pdf`), async partial => download(await ownedLink(note.assetId!), partial, account), { account });
  }
  return make(new File(folder("notes"), `${note.id}-${note.revision}-${variant}.pdf`),
    partial => download(`${apiUrl}/published/${note.id}/file?preview=${variant === "preview"}`, partial));
}

/** `own` is the uploader's original of a paid note. */
function variantOf(note: Listing, owned: boolean) {
  return note.priceMinor === 0 ? "full" : owned && note.assetId ? "own" : "preview";
}

function exportOf(note: Listing, owned: boolean, use: "save" | "print") {
  return exported(`${note.id}-${note.revision}-${variantOf(note, owned)}-${use}`, safeName(note.title, "ShelfHub note") + ".pdf");
}

/** A copy named after the note, for the share sheet. The public route counts as a download for the uploader, so each time asks again. */
export async function downloadedFile(note: Listing, owned = false) {
  const account = accountSignal(), own = variantOf(note, owned) === "own";
  return make(exportOf(note, owned, "save"),
    async partial => download(own ? await ownedLink(note.assetId!) : `${apiUrl}/notes/${note.id}/download`, partial, account), { account, again: true });
}

/** The file the reader shows, under the note's own name, which the print screen displays. */
export async function printableFile(note: Listing, owned = false) {
  const account = accountSignal();
  return make(exportOf(note, owned, "print"), async partial => new File(await readableFile(note, owned)).copy(partial, { overwrite: true }), { account });
}

/**
 * A private file from one of our own addresses, downloaded once. `name` has to change whenever the file does.
 * It goes with everything else in the private folder when its reader signs out.
 */
export function privateFile(path: string, name: string): Promise<string> {
  const account = accountSignal();
  // Several pictures can come from one PDF. They share this download, so none of them can cancel it for the others.
  return make(new File(folder(privateFolder), safeName(name, "file")), async partial => download(await privateLink(path), partial, account), { account });
}

/** What is attached to a listing: its PDF, or one of its photos. For its owner, and for a moderator while it is under review. */
export function attachmentFile({ id, revision, scope }: Pick<Listing, "id" | "revision" | "scope">, photo = 0) {
  return privateFile(`/listings/${id}/attachment?photo=${photo}&inline=true`, `${id}-${revision}-${photo}.${scope === "CAMPUS_MARKETPLACE" ? "jpg" : "pdf"}`);
}

/** One page of a private PDF as a picture, beside the PDF and gone with it. */
export async function drawnPage(pdf: string, name: string, page: number) {
  const file = new File(folder(privateFolder), safeName(name, "page") + ".jpg");
  return file.exists ? file.uri : drawPage(pdf, page, 1600, file);
}

/** A published item's photos. Their addresses change with every edit, so an old copy is never shown for a new photo. */
export function publishedPhotos({ id, extraPhotoCount = 0, publishedAt }: Pick<Card, "id" | "extraPhotoCount" | "publishedAt">) {
  return Array.from({ length: 1 + extraPhotoCount }, (_, photo) => ({
    key: `${id}-${publishedAt}-${photo}`, uri: `${apiUrl}/published/${id}/file?photo=${photo}`,
  }));
}

/** The photos of a listing that isn't public, for its owner and for moderators. */
export function attachedPhotos(listing: Pick<Listing, "id" | "revision" | "scope" | "extraPhotoCount">) {
  return Array.from({ length: 1 + (listing.extraPhotoCount ?? 0) }, (_, photo) => ({
    key: `${listing.id}-${listing.revision}-${photo}-attached`, load: () => attachmentFile(listing, photo),
  }));
}

/** One published marketplace photo as a file, for the share sheet. */
export async function downloadedPhoto(item: Pick<Card, "id" | "title" | "publishedAt">, photo: number) {
  const account = accountSignal();
  return make(exported(`${item.id}-${item.publishedAt}-${photo}`, `${safeName(item.title, "ShelfHub item")} ${photo + 1}.jpg`),
    partial => download(`${apiUrl}/published/${item.id}/file?photo=${photo}&download=true`, partial, account), { account, again: true });
}

/** A file someone sent in a conversation. */
export async function messageFile(id: number, filename: string) {
  return privateFile("/messages/files/" + id, `${id}-${safeName(filename, "attachment")}`);
}
