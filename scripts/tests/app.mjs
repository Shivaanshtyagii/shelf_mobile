// Starts a private mock on a free port and loads the app's real modules against it.
import { join } from "node:path";
import { createMock } from "../mock-api.mjs";
import { File, Paths, secureStore } from "../test-native.mjs";

export const load = path => import(new URL("../../src/" + path, import.meta.url).href);

export async function startApp({ base = "/api", bearer = false, ...options } = {}) {
  const mock = createMock(options);
  const origin = await mock.listen();
  Object.assign(process.env, {
    EXPO_PUBLIC_API_URL: origin + base, EXPO_PUBLIC_AUTH_URL: origin + "/auth", EXPO_PUBLIC_WEB_URL: "http://localhost:3000",
    EXPO_PUBLIC_PROXY_BEARER: String(bearer), EXPO_PUBLIC_GOOGLE_AUTH: "true",
  });
  return { mock, origin, session: await load("lib/session.ts"), ...await load("lib/api.ts"), ...await load("lib/errors.ts") };
}

/**
 * Plays the image classifier, which on a phone runs in a web view. `score` gets each picture's address
 * and answers with a number, or with undefined when it can't look.
 */
export async function startClassifier(score = () => 0) {
  const { currentJob, settle, subscribe } = await load("lib/classifier.ts");
  const seen = [];
  const answer = () => {
    const job = currentJob();
    if (!job || seen.includes(job.id)) return;
    seen.push(job.id);
    setImmediate(() => settle(job.id, score(Buffer.from(job.image.split(",")[1], "base64").toString())));
  };
  subscribe(answer);
  return seen;
}

/** Keeps back the answers to requests whose address matches `pattern`, until the function it returns is called. */
export function holdAnswers(pattern) {
  const real = globalThis.fetch, { promise, resolve } = Promise.withResolvers();
  globalThis.fetch = async (url, options) => {
    const response = await real(url, options);
    if (new RegExp(pattern).test(String(url))) await promise;
    return response;
  };
  return () => { globalThis.fetch = real; resolve(); };
}

let files = 0;
/** A PDF of about `size` bytes in the temporary folder, as the document picker would hand over. */
export function pdfFile(size = 2000, text = "") {
  const file = new File(join(Paths.cache.uri, `pick-${++files}.pdf`));
  file.write(Buffer.concat([Buffer.from("%PDF-1.4\n" + text), Buffer.alloc(Math.max(0, size - 9 - text.length), 32)]));
  return { uri: file.uri, name: "Notes.pdf", size: file.size, type: "application/pdf" };
}

export function photoFile() {
  const file = new File(join(Paths.cache.uri, `pick-${++files}.jpg`));
  file.write(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]));
  return { uri: file.uri, name: "photo.jpg", size: file.size, type: "image/jpeg" };
}

/** What is left of the session on the phone. */
export const storedSession = () => [...secureStore.entries].find(([key]) => key.startsWith("shelfhub.session."))?.[1];
