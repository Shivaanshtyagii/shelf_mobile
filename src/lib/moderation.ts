import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { classify } from "./classifier";
import { ApiError, Cancelled } from "./errors";
import { pageCount, withPageImage } from "./pdf";

/** What the server's ClientModerationSignal takes. The server scans every file again and never relies on this alone. */
export type ClientSignal = { sampledPages: number[]; clientFlagHint: boolean; maxScore?: number; scannerVersion: string };

/** For pictures nobody has looked at, such as files in a message. The server sends them to a person. */
export const unscannedPhoto: ClientSignal = { sampledPages: [], clientFlagHint: true, scannerVersion: "mobile-none" };

// The same model, limits and sample pages as the website's client-moderation.ts.
const scannerVersion = "NSFWJS-MobileNetV2";
const blockedAbove = 0.7;
const reviewFrom = 0.4;
const edge = 1024;

export function scanResult(sampledPages: number[], maxScore: number, requireReview = false): ClientSignal {
  if (maxScore > blockedAbove) throw new ApiError(400, "This file may contain explicit content, so it can’t be uploaded.", "BLOCKED");
  return { sampledPages, maxScore, clientFlagHint: requireReview || maxScore >= reviewFrom, scannerVersion };
}

export function samplePages(count: number) {
  if (count <= 3) return Array.from({ length: count }, (_, index) => index + 1);
  return [...new Set((count <= 12 ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).map(fraction => 1 + Math.round((count - 1) * fraction)))];
}

async function smallPhoto(uri: string) {
  const context = ImageManipulator.manipulate(uri);
  let picture = await context.renderAsync();
  if (Math.max(picture.width, picture.height) > edge) {
    context.resize(picture.width >= picture.height ? { width: edge } : { height: edge });
    picture = await context.renderAsync();
  }
  const { base64, uri: copy } = await picture.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  new File(copy).delete();
  if (!base64) throw new Error("The photo couldn't be read.");
  return base64;
}

/** Looks at a photo, or at a few pages of a PDF, on this phone. Refuses explicit files and locked or damaged PDFs. */
export async function scanFile({ uri, type }: { uri: string; type: string }, { signal, onSample }: {
  signal?: AbortSignal; onSample?: (index: number, total: number) => void;
} = {}): Promise<ClientSignal> {
  const pdf = type === "application/pdf";
  const sampled: number[] = [];
  let maxScore = 0;
  async function look(base64: string, page: number) {
    if (signal?.aborted) throw new Cancelled();
    const score = await classify("data:image/jpeg;base64," + base64, { signal });
    sampled.push(page);
    maxScore = Math.max(maxScore, score);
  }
  try {
    if (!pdf) await look(await smallPhoto(uri), 1);
    else {
      const pages = samplePages(await pageCount(uri) ?? 0);
      for (const [index, page] of pages.entries()) {
        if (signal?.aborted) throw new Cancelled();
        onSample?.(index + 1, pages.length);
        await look(await withPageImage(uri, page, edge, image => image.base64()), page);
        if (maxScore > blockedAbove) break;
      }
    }
  } catch (error) {
    if (error instanceof Cancelled || error instanceof ApiError) throw error;
    // The server can still check a PDF by itself. A photo waits for a person.
    return scanResult(sampled, maxScore, !pdf);
  }
  return scanResult(sampled, maxScore);
}
