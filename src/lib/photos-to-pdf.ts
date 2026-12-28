import { Directory, File, FileMode, Paths } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { ApiError, Cancelled } from "./errors";
import { scansFolder } from "./note-files";
import { writePdf } from "./pdf-writer";
import { maxDocumentBytes } from "./storage-plan";
import type { Attachment } from "./uploads";

/** A photo to become a page, and how many quarter turns clockwise its reader wants. */
export type ScanPage = { id: string; uri: string; width: number; height: number; turns: number };

/** The server's limit for one document. */
export const maxPages = 200;
// The website's settings: sharp enough for small handwriting at about half a megabyte a page.
const longEdge = 2000;
const quality = 0.8;

/** Turns, shrinks and compresses one photo. The copy it makes is deleted as soon as it has been read. */
async function pageJpeg({ uri, turns }: ScanPage) {
  const context = ImageManipulator.manipulate(uri);
  if (turns % 4) context.rotate((turns % 4) * 90);
  let picture = await context.renderAsync();
  if (Math.max(picture.width, picture.height) > longEdge) {
    context.resize(picture.width >= picture.height ? { width: longEdge } : { height: longEdge });
    picture = await context.renderAsync();
  }
  const copy = new File((await picture.saveAsync({ format: SaveFormat.JPEG, compress: quality })).uri);
  try {
    return await copy.bytes();
  } finally {
    copy.delete();
  }
}

let made = 0;

/** One PDF from the photos, in their order. Pages are written one at a time, so 200 photos need the memory of one. */
export async function photosToPdf(pages: ScanPage[], { signal, onPage }: { signal?: AbortSignal; onPage?: (page: number, total: number) => void } = {}): Promise<Attachment> {
  if (!pages.length || pages.length > maxPages) throw new ApiError(400, `Choose between 1 and ${maxPages} photos.`);
  const folder = new Directory(Paths.cache, scansFolder);
  folder.create({ intermediates: true, idempotent: true });
  const file = new File(folder, `scan-${Date.now()}-${++made}.pdf`);
  file.create({ overwrite: true });
  const handle = file.open(FileMode.WriteOnly);
  try {
    await writePdf(pages.length, async index => {
      if (signal?.aborted) throw new Cancelled();
      onPage?.(index + 1, pages.length);
      return pageJpeg(pages[index]);
    }, bytes => handle.writeBytes(bytes as Uint8Array<ArrayBuffer>));
    if (signal?.aborted) throw new Cancelled();
    handle.close();
  } catch (error) {
    handle.close();
    if (file.exists) file.delete();
    if (error instanceof Cancelled) throw error;
    throw new ApiError(400, "One of the photos couldn’t be read. Remove it, or choose it again.", "PHOTO");
  }
  const size = file.size;
  if (size > maxDocumentBytes) {
    file.delete();
    throw new ApiError(400, "These photos make a PDF over 256 MB. Use fewer pages.", "TOO_LARGE");
  }
  return { uri: file.uri, name: "ShelfHub scan.pdf", size, type: "application/pdf", pages: pages.length };
}

/** Removes PDFs made here and copies the system pickers left behind, once they are uploaded or no longer wanted. */
export function discard(uris: string[]) {
  for (const uri of uris) {
    // Only ever our own cache. A file someone chose elsewhere stays where it is.
    if (!uri.startsWith(Paths.cache.uri)) continue;
    try {
      const file = new File(uri);
      if (file.exists) file.delete();
    } catch {
      // The system clears the cache by itself as well.
    }
  }
}
