/** Mirrors AssetProperties and DocumentUploads in Spring. Sizes are bytes. */
export const partBytes = 8 * 1024 ** 2;
export const maxDocumentBytes = 256 * 1024 ** 2;

type Target = { partNumber: number; offset: number; sizeBytes: number; url: string };
export type UploadPlan = { multipart: boolean; contentType: string; expiresInSeconds: number; targets: Target[] };

/** R2Storage uses path-style presigning. Only the local mock can serve its own files. */
export function storageDestination(link: string, apiUrl: string, development: boolean) {
  try {
    const url = new URL(link);
    if (url.username || url.password || url.hash || url.pathname === "/") return false;
    if (url.protocol === "https:" && !url.port && /^[a-z0-9-]+\.r2\.cloudflarestorage\.com$/.test(url.hostname)) return true;
    if (!development) return false;
    const api = new URL(apiUrl);
    return ["localhost", "127.0.0.1"].includes(url.hostname) && url.origin === api.origin
      && url.pathname !== api.pathname && !url.pathname.startsWith(api.pathname + "/");
  } catch {
    return false;
  }
}

/** Check all offsets before sending any bytes. Resuming by ETag count requires fixed boundaries. */
export function validPdfPlan(plan: UploadPlan, size: number, allowed: (link: string) => boolean) {
  if (!Number.isSafeInteger(size) || size <= 0 || size > maxDocumentBytes
      || plan?.contentType !== "application/pdf" || plan.multipart !== (size > partBytes)
      || !Number.isSafeInteger(plan.expiresInSeconds) || plan.expiresInSeconds <= 0
      || !Array.isArray(plan.targets) || plan.targets.length !== Math.ceil(size / partBytes)) return false;
  const destinations = new Set<string>();
  for (const [index, target] of plan.targets.entries()) {
    const offset = index * partBytes;
    if (target?.partNumber !== index + 1 || target.offset !== offset
        || target.sizeBytes !== Math.min(partBytes, size - offset)
        || typeof target.url !== "string" || !allowed(target.url) || destinations.has(target.url)) return false;
    destinations.add(target.url);
  }
  return true;
}
