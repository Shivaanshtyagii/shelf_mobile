// Stand-ins for native modules, for tests only. Files are real files in a temporary folder and requests are real requests.
import { closeSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readSync, renameSync, rmSync, statSync, writeFileSync, writeSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";

// expo-secure-store
export const secureStore = { entries: new Map(), failDelete: false, delay: 0, saving: 0 };
const wait = () => new Promise(resolve => setTimeout(resolve, secureStore.delay));
export async function getItemAsync(key) { return secureStore.entries.get(key) ?? null; }
export async function setItemAsync(key, value) {
  if (!/^[\w.-]+$/.test(key)) throw new Error("Invalid SecureStore key");
  secureStore.saving++;
  await wait();
  secureStore.entries.set(key, value);
  secureStore.saving--;
}
export async function deleteItemAsync(key) {
  if (secureStore.failDelete) throw new Error("Keychain unavailable");
  secureStore.entries.delete(key);
}

// expo-web-browser. A test sets `browser.open` to play the person in front of it.
export const browser = { open: async () => ({ type: "cancel" }) };
export const openAuthSessionAsync = (url, returnUrl) => browser.open(url, returnUrl);

// expo. Stands in for modules/shelf-pdf: it counts page objects, and a test marks a file as locked or damaged with a word.
export const pdf = { available: true, drawn: [] };
const refuse = code => { throw Object.assign(new Error(code), { code }); };
const shelfPdf = {
  async pageCount(uri) {
    const text = readFileSync(uri, "latin1");
    if (text.includes("LOCKED")) refuse("ERR_PDF_LOCKED");
    if (text.includes("DAMAGED")) refuse("ERR_PDF_DAMAGED");
    return Number(text.match(/PAGES=(\d+)/)?.[1] ?? 1);
  },
  async renderPage(uri, page, edge, target) {
    pdf.drawn.push(page);
    writeFileSync(target, `page ${page}`);
    return target;
  },
};
export const requireOptionalNativeModule = name => name === "ShelfPdf" && pdf.available ? shelfPdf : null;

// expo-image-manipulator. A picture is a small JPEG whose size a test can choose, and every operation is written down.
export const pictures = { width: 4000, height: 3000, log: [], broken: false };
export const SaveFormat = { JPEG: "jpeg" };
/** The smallest file with a readable JPEG frame header. */
export const jpeg = (width, height, components = 3) => Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 1, 0xff, 0xc0, 0, 11, 8, height >> 8, height & 255, width >> 8, width & 255, components, 1, 0x11, 0, 0xff, 0xd9]);
export const ImageManipulator = {
  manipulate(uri) {
    if (pictures.broken) throw new Error("Could not decode");
    let { width, height } = pictures;
    return {
      rotate(degrees) { pictures.log.push(["rotate", degrees]); if (degrees % 180) [width, height] = [height, width]; },
      resize(size) { const scale = size.width ? size.width / width : size.height / height; width = Math.round(width * scale); height = Math.round(height * scale); pictures.log.push(["resize", width, height]); },
      async renderAsync() {
        const at = { width, height };
        return { ...at, async saveAsync({ base64 } = {}) {
          const folder = join(Paths.cache.uri, "ImageManipulator");
          mkdirSync(folder, { recursive: true });
          const copy = join(folder, `${pictures.log.push(["save", basename(uri)])}.jpg`);
          writeFileSync(copy, jpeg(at.width, at.height));
          return { uri: copy, ...at, ...(base64 && { base64: Buffer.from(basename(uri)).toString("base64") }) };
        } };
      },
    };
  },
};

// expo-clipboard, expo-print
export const setStringAsync = async () => true;
export const printer = { print: async () => {} };
export const printAsync = options => printer.print(options);

// react-native
export const Alert = { alert() {} };
export const Share = { share: async () => {} };
export const AppState = { currentState: "active", addEventListener: () => ({ remove() {} }) };

// expo-network, expo-haptics, expo-router
export const addNetworkStateListener = () => ({ remove() {} });
export const impactAsync = async () => {};
export const selectionAsync = async () => {};
export const ImpactFeedbackStyle = { Light: "light" };
export const useRouter = () => ({ push() {} });
export const useIsFocused = () => true;

// @/ui/feedback
export const toasts = [];
export function showToast(text) { if (text) toasts.push(text); }

// expo-file-system
export const Paths = { cache: { uri: mkdtempSync(join(tmpdir(), "shelfhub-test-")) }, document: { uri: mkdtempSync(join(tmpdir(), "shelfhub-documents-")) } };
process.on("exit", () => { for (const { uri } of Object.values(Paths)) rmSync(uri, { recursive: true, force: true }); });
export const FileMode = { ReadOnly: "r", WriteOnly: "r+" };
export const UploadType = { MULTIPART: 1, BINARY_CONTENT: 0 };
const path = parts => join(...parts.map(part => typeof part === "string" ? part : part.uri));

export class Directory {
  constructor(...parts) { this.uri = path(parts); }
  get exists() { return existsSync(this.uri); }
  create() { mkdirSync(this.uri, { recursive: true }); }
  delete() { rmSync(this.uri, { recursive: true }); }
}

export class File {
  constructor(...parts) { this.uri = path(parts); }
  get name() { return basename(this.uri); }
  get exists() { return existsSync(this.uri); }
  get size() { return this.exists ? statSync(this.uri).size : 0; }
  get parentDirectory() { return new Directory(dirname(this.uri)); }
  create() { writeFileSync(this.uri, ""); }
  write(data) { writeFileSync(this.uri, data); }
  textSync() { return readFileSync(this.uri, "utf8"); }
  async bytes() { return new Uint8Array(readFileSync(this.uri)); }
  async base64() { return readFileSync(this.uri, "base64"); }
  async copy(target) { copyFileSync(this.uri, target.uri); }
  delete() { rmSync(this.uri); }
  async move(target) { renameSync(this.uri, target.uri); }
  open(mode = FileMode.ReadOnly) {
    const descriptor = openSync(this.uri, mode);
    let offset = 0;
    return {
      set offset(value) { offset = value; },
      async readBytes(length) {
        const bytes = new Uint8Array(length);
        const read = readSync(descriptor, bytes, 0, length, offset);
        offset += read;
        return bytes.subarray(0, read);
      },
      async writeBytes(bytes) { offset += writeSync(descriptor, bytes, 0, bytes.length, offset); },
      close: () => closeSync(descriptor),
    };
  }
  async upload(url, { httpMethod, fieldName, mimeType, headers, parameters = {}, onProgress, signal }) {
    const form = new FormData();
    for (const [name, value] of Object.entries(parameters)) form.append(name, value);
    form.append(fieldName, new Blob([readFileSync(this.uri)], { type: mimeType }), this.name);
    onProgress?.({ bytesSent: this.size, totalBytes: this.size });
    const response = await fetch(url, { method: httpMethod, headers, body: form, signal });
    return { status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() };
  }
  static async downloadFileAsync(url, target, { signal } = {}) {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error("Download failed with status " + response.status);
    writeFileSync(target.uri, Buffer.from(await response.arrayBuffer()));
    return target;
  }
}
