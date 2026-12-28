import { requireOptionalNativeModule } from "expo";
import { Directory, File, Paths } from "expo-file-system";
import { ApiError } from "./errors";

type NativePdf = {
  pageCount(uri: string): Promise<number>;
  renderPage(uri: string, page: number, edge: number, target: string): Promise<string>;
};

// modules/shelf-pdf. Expo Go doesn't have it, so there a PDF is neither counted nor drawn.
const native = requireOptionalNativeModule<NativePdf>("ShelfPdf");

/** Whether this build can count and draw pages. */
export const canDrawPdf = native !== null;

/** Explains why a PDF can't be used, or returns undefined for any other fault. */
export function pdfProblem(error: unknown) {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === "ERR_PDF_LOCKED") return new ApiError(400, "This PDF is locked with a password. Remove the password, then choose it again.", "PDF_LOCKED");
  if (code === "ERR_PDF_DAMAGED") return new ApiError(400, "This PDF is damaged and can’t be read. Choose another file.", "PDF_DAMAGED");
}

/** How many pages a local PDF has, or undefined where this build can't tell. Refuses a locked or damaged file. */
export async function pageCount(uri: string) {
  if (!native) return undefined;
  try {
    return await native.pageCount(uri);
  } catch (error) {
    throw pdfProblem(error) ?? error;
  }
}

/** Draws one page as a JPEG into `target`. `edge` is its longest side in pixels. */
export async function drawPage(uri: string, page: number, edge: number, target: File) {
  if (!native) throw new Error("This build can't draw PDF pages.");
  await native.renderPage(uri, page, edge, target.uri);
  return target.uri;
}

let drawings = 0;

/** Draws one page and hands the picture to `read`. It is gone afterwards. */
export async function withPageImage<T>(uri: string, page: number, edge: number, read: (image: File) => Promise<T>): Promise<T> {
  const folder = new Directory(Paths.cache, "pages");
  folder.create({ intermediates: true, idempotent: true });
  const image = new File(folder, `${++drawings}.jpg`);
  try {
    await drawPage(uri, page, edge, image);
    return await read(image);
  } finally {
    if (image.exists) image.delete();
  }
}
