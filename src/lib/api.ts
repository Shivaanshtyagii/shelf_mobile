import { storageDestination } from "./storage-plan";
import { apiUrl } from "./config";
import { ApiError } from "./errors";
import { limited, type Limits } from "./request";
import { accessToken, accountSignal, optionalToken } from "./session";

type RequestOptions = { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown; signal?: AbortSignal; timeout?: number; /** Guests can read this too, so a sign-in outage must not stop it. */ guests?: boolean };

const fallbacks: Record<number, string> = {
  401: "Sign in to continue.",
  403: "You don’t have access to this action.",
  404: "That’s no longer available.",
  409: "This changed since you opened it. Refresh and try again.",
  413: "That file is too large.",
  429: "Too many tries. Wait a minute, then try again.",
  502: "ShelfHub is temporarily unavailable. Try again soon.",
  503: "ShelfHub is temporarily unavailable. Try again soon.",
  504: "ShelfHub is temporarily unavailable. Try again soon.",
};

/** Turns any answer into its JSON or an ApiError. A proxy's HTML error page never reaches the screen. */
export function readAnswer(status: number, contentType: string, text: string) {
  let json: { detail?: unknown } | undefined;
  if (text && contentType.includes("json")) {
    try {
      json = JSON.parse(text);
    } catch {
      throw new ApiError(status >= 400 ? status : 502, fallbacks[status] ?? "ShelfHub sent an answer the app can’t read. Try again.");
    }
  }
  if (status < 200 || status >= 300) {
    throw new ApiError(status, typeof json?.detail === "string" ? json.detail : fallbacks[status] ?? "The request could not be completed.");
  }
  // Public Wi-Fi sign-in pages answer 200 with HTML.
  if (text && contentType.includes("html")) throw new ApiError(502, "This network didn’t reach ShelfHub. Check its sign-in page, then try again.");
  return json;
}

/**
 * Runs a request as the current member, or as a guest. A 401 means the server did nothing,
 * so any request can safely be sent once more with a new token.
 */
export async function withToken<T>(limits: Limits, send: (token: string | undefined, signal: AbortSignal) => Promise<T>, status: (result: T) => number, guests = false): Promise<T> {
  return limited({ ...limits, ended: accountSignal() }, async signal => {
    const token = await (guests ? optionalToken() : accessToken());
    if (signal.aborted) throw new Error("aborted");
    const result = await send(token, signal);
    if (status(result) !== 401 || !token) return result;
    const renewed = await accessToken({ rejected: token });
    if (signal.aborted) throw new Error("aborted");
    const second = await send(renewed, signal);
    if (status(second) === 401 && renewed) {
      // Neon still accepts this session, so signing out would not help. The two servers disagree about the branch.
      throw new ApiError(401, "You’re signed in, but ShelfHub couldn’t confirm it. Try again later.", "SESSION_REFUSED");
    }
    return second;
  });
}

function request(path: string, { method = "GET", body }: RequestOptions, token: string | undefined, signal: AbortSignal, redirect: "follow" | "manual") {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  return fetch(apiUrl + path, { method, headers, signal, redirect, credentials: "omit", body: body === undefined ? undefined : JSON.stringify(body) });
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const answer = await withToken(options, async (token, signal) => {
    const response = await request(path, options, token, signal, "follow");
    // Follow, bookmark and delete answer with an empty body.
    return { status: response.status, type: response.headers.get("content-type") ?? "", text: await response.text() };
  }, ({ status }) => status, options.guests);
  return readAnswer(answer.status, answer.type, answer.text) as T;
}

/**
 * Where a private file is, without following the redirect. Following it would hand the member's token to storage.
 * The link opens the file for anyone, so keep it out of logs, state and caches.
 */
export async function privateLink(path: string, signal?: AbortSignal): Promise<string> {
  const { status, type, text, location } = await withToken({ signal }, async (token, signal) => {
    const response = await request(path, {}, token, signal, "manual");
    return {
      status: response.status, type: response.headers.get("content-type") ?? "", location: response.headers.get("location"),
      text: response.status >= 400 ? await response.text() : "",
    };
  }, result => result.status);
  if (status >= 300 && status < 400 && location && isStorageLink(location)) return location;
  readAnswer(status, type, text);
  throw new ApiError(502, "That file isn’t available right now. Try again soon.");
}

/** Restrict private transfers to the API's R2 service or the local demo. */
export function isStorageLink(link: string) {
  return storageDestination(link, apiUrl, __DEV__);
}
