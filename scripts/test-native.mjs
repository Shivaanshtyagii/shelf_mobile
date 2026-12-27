// Stand-ins for native modules, for tests only. Files are real files in a temporary folder and requests are real requests.
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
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

// react-native
export const AppState = { currentState: "active", addEventListener: () => ({ remove() {} }) };

// expo-network, expo-haptics, expo-router
export const addNetworkStateListener = () => ({ remove() {} });
export const impactAsync = async () => {};
export const selectionAsync = async () => {};
export const ImpactFeedbackStyle = { Light: "light" };
export const useRouter = () => ({ push() {} });

// @/ui/feedback
export const toasts = [];
export function showToast(text) { if (text) toasts.push(text); }

// expo-file-system
export const Paths = { cache: { uri: mkdtempSync(join(tmpdir(), "shelfhub-test-")) } };
process.on("exit", () => rmSync(Paths.cache.uri, { recursive: true, force: true }));
export const FileMode = { ReadOnly: "r" };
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
  write(data) { writeFileSync(this.uri, data); }
  delete() { rmSync(this.uri); }
  async move(target) { renameSync(this.uri, target.uri); }
  open() {
    const descriptor = openSync(this.uri, "r");
    let offset = 0;
    return {
      set offset(value) { offset = value; },
      async readBytes(length) {
        const bytes = new Uint8Array(length);
        const read = readSync(descriptor, bytes, 0, length, offset);
        offset += read;
        return bytes.subarray(0, read);
      },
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
  static async downloadFileAsync(url, target) {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Download failed with status " + response.status);
    writeFileSync(target.uri, Buffer.from(await response.arrayBuffer()));
    return target;
  }
}
