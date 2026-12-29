import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";
import { authRelayUrl, authUrl, memberGapText, webUrl } from "./config";
import { ApiError, Cancelled } from "./errors";
import { limited, pause } from "./request";
import { jwtExpiry, jwtIssuer, sessionCookie } from "./tokens";

/** A Keychain/Keystore key for this Neon branch only, so a development session never reaches production or the reverse. */
export function scopedKey(name: string) {
  return `shelfhub.${name}.${(authUrl ?? "none").replace(/[^A-Za-z0-9._-]+/g, "_")}`;
}

// The long-lived Neon Auth session sits in Keychain/Keystore. The 15-minute API token stays in memory.
const storageKey = scopedKey("session");
const unscopedKey = "shelfhub.session";

let session: string | null = null;
let jwt: { token: string; expiresAt: number } | undefined;
let minting: Promise<string | undefined> | undefined;
/** Failed refreshes in a row. After the third, requests stop asking Neon until `until`. */
let outage: { failures: number; until: number; error?: unknown } = { failures: 0, until: 0 };
/** Aborted when the current account ends, which stops everything still running for it. */
let account = new AbortController();
/** Storage writes happen in order, so a slow save can never land after the sign-out that followed it. */
let writes: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();
const endListeners = new Set<(reason: "signed-out" | "expired") => void>();

function setSession(next: string | null) {
  session = next;
  jwt = undefined;
  minting = undefined;
  outage = { failures: 0, until: 0 };
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useSignedIn() {
  return useSyncExternalStore(subscribe, () => session !== null);
}

/** Runs when an account leaves this device, so private data can go with it. */
export function onSessionEnd(listener: (reason: "signed-out" | "expired") => void) {
  endListeners.add(listener);
  return () => { endListeners.delete(listener); };
}

export function accountSignal() {
  return account.signal;
}

function store(work: () => Promise<unknown>) {
  const next = writes.then(work, work);
  writes = next.catch(() => {});
  return next;
}

export async function restoreSession() {
  // A restored backup can leave an entry this device cannot decrypt. Treat that as signed out.
  // A build that can't use accounts leaves the entry alone and reads as a guest.
  const saved = authUrl && !memberGapText ? await SecureStore.getItemAsync(storageKey).catch(() => null) : null;
  // Earlier builds used one key for every environment, so nobody can say which branch it belongs to.
  await SecureStore.deleteItemAsync(unscopedKey).catch(() => {});
  setSession(saved || null);
}

async function endSession(reason: "signed-out" | "expired") {
  const hadSession = session !== null;
  setSession(null);
  account.abort();
  account = new AbortController();
  if (hadSession) endListeners.forEach(listener => listener(reason));
  // If the entry can't be removed, blank it. Otherwise the account would be back at the next launch.
  await store(() => SecureStore.deleteItemAsync(storageKey).catch(() => SecureStore.setItemAsync(storageKey, "")));
}

async function startSession(cookie: string) {
  const signal = account.signal;
  await store(() => SecureStore.setItemAsync(storageKey, cookie));
  if (signal.aborted) throw new Cancelled();
  setSession(cookie);
}

type AuthRequest = { cookie?: string | null; body?: unknown; signal?: AbortSignal };

export async function authRequest(path: string, { cookie, body, signal }: AuthRequest = {}) {
  if (memberGapText) throw new ApiError(503, memberGapText, "NOT_CONFIGURED");
  const headers: Record<string, string> = { Accept: "application/json", Origin: webUrl };
  if (cookie) headers.Cookie = cookie;
  if (body) headers["Content-Type"] = "application/json";
  return limited({ signal }, async signal => {
    // Without a name of its own, this failure would read as "Couldn't connect to ShelfHub".
    const send = (base: string | undefined) => fetch(base + path, {
      method: body ? "POST" : "GET", headers, body: body ? JSON.stringify(body) : undefined, signal,
      credentials: "omit", // Keep the session out of the unencrypted system cookie jar.
    });
    // A website without the relay answers 404, and has not passed anything on.
    const ask = async () => {
      const relayed = authRelayUrl ? await send(authRelayUrl) : undefined;
      return relayed && relayed.status !== 404 ? relayed : send(authUrl);
    };
    const response = await ask().catch(error => {
      if (signal.aborted) throw error;
      throw new ApiError(503, "Couldn’t reach ShelfHub sign-in. Check your connection and try again.", "AUTH_UNREACHABLE");
    });
    const data: unknown = await response.json().catch(() => null);
    return { ok: response.ok, status: response.status, setCookie: response.headers.get("set-cookie"), data };
  });
}

const plainWords: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "That email and password don’t match. Try again.",
  INVALID_EMAIL: "Check the email address and try again.",
  PASSWORD_TOO_SHORT: "Choose a longer password.",
  PASSWORD_TOO_LONG: "Choose a shorter password.",
  INVALID_TOKEN: "That reset link has expired or was already used. Ask for a new one.",
  INVALID_OTP: "That code isn’t right. Check it and try again.",
  OTP_EXPIRED: "That code has expired. Send a new one.",
  TOO_MANY_ATTEMPTS: "Too many tries with that code. Send a new one.",
  USER_ALREADY_EXISTS: "There’s already an account with this email. Sign in instead.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "There’s already an account with this email. Sign in instead.",
  // Someone signing in can't fix this one. The address in EXPO_PUBLIC_WEB_URL is missing from the branch's trusted domains.
  INVALID_ORIGIN: "Sign-in isn’t set up correctly for this version of the app.",
};

export function authError({ status, data }: { status: number; data: unknown }) {
  const { message, code } = (data ?? {}) as { message?: string; code?: string };
  const fallback = status === 429 ? "Too many tries. Wait a minute, then try again." : "Sign-in is temporarily unavailable. Try again soon.";
  return new ApiError(status, plainWords[code ?? ""] ?? (status < 500 && status !== 429 ? message : undefined) ?? fallback, code);
}

/** Posts to Neon Auth and keeps the session if the answer starts one. */
async function authPost<T>(path: string, body: Record<string, string>) {
  const before = session;
  const response = await authRequest(path, { cookie: before, body, signal: account.signal });
  if (!response.ok) throw authError(response);
  const cookie = sessionCookie(response.setCookie);
  if (cookie) await adoptSession(cookie, before);
  return response.data as T | null;
}

/** Keeps a new session, unless someone signed in or out while it was on its way. */
export async function adoptSession(cookie: string, before: string | null) {
  if (session !== before) throw new Cancelled();
  await startSession(cookie);
}

export function currentSession() {
  return session;
}

export async function signIn(email: string, password: string) {
  await authPost("/sign-in/email", { email, password });
  if (!session) throw new ApiError(502, "Sign-in didn’t return a session. Try again.");
}

/** Whether this also signs the person in depends on the Neon Auth setting for verifying email at sign-up. */
export async function signUp(name: string, email: string, password: string) {
  const data = await authPost<{ user?: { emailVerified?: boolean } }>("/sign-up/email", { name, email, password, callbackURL: webUrl + "/" });
  return { signedIn: session !== null, verified: data?.user?.emailVerified === true };
}

export async function sendEmailCode(email: string) {
  await authPost("/email-otp/send-verification-otp", { email, type: "email-verification" });
}

export async function verifyEmail(email: string, otp: string) {
  await authPost("/email-otp/verify-email", { email, otp });
  // The current token still says the email is unverified.
  jwt = undefined;
  minting = undefined;
  return { signedIn: session !== null };
}

/** Neon refuses app addresses, so the email opens a page on the website. It offers this app and the website's own form. */
export async function requestPasswordReset(email: string, expoGo = false) {
  const preview = __DEV__ && expoGo && webUrl === "http://localhost:3000";
  await authPost("/request-password-reset", { email, redirectTo: webUrl + "/mobile-auth/reset" + (preview ? "?preview=expo" : "") });
}

/** Neon accepts each token once, and only for an hour. */
export async function resetPassword(token: string, newPassword: string) {
  await authPost("/reset-password", { token, newPassword });
}

/** Always signs this device out. `revoked` says whether the server also ended the session. */
export async function signOut() {
  const cookie = session;
  await endSession("signed-out");
  if (!cookie) return { revoked: true };
  const revoked = await authRequest("/sign-out", { cookie, body: {} }).then(({ ok, status }) => ok || status === 401, () => false);
  return { revoked };
}

/** Waits 10, 20, 40 and then 60 seconds between tries while sign-in stays down, however many screens ask. */
async function refresh(cookie: string) {
  if (Date.now() < outage.until) throw outage.error;
  try {
    const token = await mint(cookie);
    if (session === cookie) outage = { failures: 0, until: 0 };
    return token;
  } catch (error) {
    if (session === cookie && !(error instanceof Cancelled)) {
      const failures = outage.failures + 1;
      const wait = failures < 3 ? 0 : Math.min(60_000, 10_000 * 2 ** (failures - 3));
      outage = { failures, until: Date.now() + wait, error };
    }
    throw error;
  }
}

async function mint(cookie: string) {
  const response = await authRequest("/token", { cookie });
  if (session !== cookie) return undefined;
  if (response.status === 401) {
    await endSession("expired");
    return undefined;
  }
  const token = response.ok ? (response.data as { token?: string } | null)?.token : undefined;
  if (!token) throw new ApiError(503, "Sign-in is temporarily unavailable. Try again soon.");
  const issuer = jwtIssuer(token);
  if (issuer && authUrl && new URL(authUrl).origin !== issuer) throw new ApiError(503, "Sign-in isn’t set up correctly for this version of the app.", "ISSUER_MISMATCH");
  jwt = { token, expiresAt: jwtExpiry(token) };
  return token;
}

/**
 * A bearer token for the API, or undefined for guests. Concurrent callers share one refresh.
 * Pass a token the server refused as `rejected`. If another request already replaced it, that newer one is returned.
 */
export async function accessToken({ rejected }: { rejected?: string } = {}) {
  if (!session) return undefined;
  if (jwt && jwt.token !== rejected && jwt.expiresAt - 60_000 > Date.now()) return jwt.token;
  const current = minting ??= refresh(session);
  try {
    return await current;
  } finally {
    if (minting === current) minting = undefined;
  }
}

/**
 * A token for something guests can read too. When sign-in is down or slow, this answers undefined, so the
 * request goes out as a guest's instead of failing. The refresh carries on for whoever asks next.
 */
export async function optionalToken(patience = 5000) {
  const token = accessToken().catch(error => {
    if (error instanceof Cancelled) throw error;
    return undefined;
  });
  const waited = new AbortController();
  try {
    return await Promise.race([token, pause(patience, waited.signal).then(() => undefined, () => undefined)]);
  } finally {
    waited.abort();
  }
}
