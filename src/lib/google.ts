import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";
import { authUrl, googleAuth, webUrl } from "./config";
import { isLocalHost } from "./environment";
import { ApiError, Cancelled } from "./errors";
import { accountSignal, adoptSession, authError, authRequest, currentSession, scopedKey } from "./session";
import { challengeCookie, sessionCookie } from "./tokens";

/**
 * Google through Neon Auth, in the system browser. Google returns to Neon Auth, which holds the client secret and checks
 * state and PKCE. Neon then returns here with a one-time verifier. The verifier only works together with the challenge
 * cookie that this app received when it started, so a copied or forged return link signs nobody in.
 */
export const googleReturnUrl = "shelfhub://auth/google";
/** Expo Go can't receive our scheme. The website sends people here only on localhost in development. */
const previewReturnUrl = "exp://127.0.0.1:8081/--/auth/google";
const verifierName = "neon_auth_session_verifier";
const challengeKey = scopedKey("google");
const lifetime = 10 * 60_000;

let browserOpen = false;

/** The verifier in a return link, or undefined for anything that isn't exactly our return address. */
export function returnVerifier(link: string) {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return undefined;
  }
  if (url.protocol !== "shelfhub:" || url.host !== "auth" || url.pathname !== "/google" || url.searchParams.has("error")) return undefined;
  const values = url.searchParams.getAll(verifierName);
  return values.length === 1 && /^[\w.~%+/=-]{8,2048}$/.test(values[0]) ? values[0] : undefined;
}

let held: string | undefined;

/** Keeps a return link's verifier out of the route, where history and logs would see it. */
export function holdReturn(link: string) {
  held = returnVerifier(link);
}

export function takeReturn() {
  const verifier = held;
  held = undefined;
  return verifier;
}

/** Whether the browser call is still waiting and will handle the return link itself. */
export function isGoogleSignInOpen() {
  return browserOpen;
}

/** Where a link leads. A Google return never becomes a route with its verifier still in it. */
export function returnRoute(link: string, initial: boolean) {
  if (__DEV__ && link.startsWith(previewReturnUrl + "?")) link = googleReturnUrl + link.slice(previewReturnUrl.length);
  if (!/^(shelfhub:\/\/|\/)?\/?auth\/google\b/.test(link)) return link;
  // The browser call that is still waiting gets the same link and finishes the sign-in itself.
  if (!initial && browserOpen) return null;
  holdReturn(link);
  return "/auth/google";
}

function safeStart(address: unknown) {
  if (typeof address !== "string") return undefined;
  try {
    const url = new URL(address);
    const auth = new URL(authUrl!);
    if (url.protocol === "https:" && (url.host === "accounts.google.com" || url.host === auth.host)) return url.href;
    // The local mock plays Google itself.
    return __DEV__ && isLocalHost(url.hostname) && url.host === auth.host ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** Uses the stored challenge up. Each one is good for a single try. */
async function takeChallenge() {
  const saved = await SecureStore.getItemAsync(challengeKey).catch(() => null);
  await SecureStore.deleteItemAsync(challengeKey).catch(() => {});
  if (!saved) return undefined;
  try {
    const { cookie, expiresAt } = JSON.parse(saved) as { cookie: string; expiresAt: number };
    return expiresAt > Date.now() ? cookie : undefined;
  } catch {
    return undefined;
  }
}

export async function finishGoogleSignIn(verifier: string) {
  const signal = accountSignal();
  const before = currentSession();
  const challenge = await takeChallenge();
  if (!challenge || before) throw new ApiError(400, "That Google sign-in has expired. Start it again.", "GOOGLE_EXPIRED");
  const response = await authRequest(`/get-session?disableCookieCache=true&${verifierName}=${encodeURIComponent(verifier)}`, { cookie: challenge, signal });
  if (!response.ok) throw authError(response);
  const cookie = sessionCookie(response.setCookie);
  if (!cookie || !(response.data as { session?: unknown } | null)?.session) throw new ApiError(502, "Google sign-in didn’t finish. Try again.", "GOOGLE_NO_SESSION");
  await adoptSession(cookie, before);
}

/**
 * Finishes a sign-in after Android closed the app while the browser was in front.
 * Android can deliver the same link again when the app is reopened from recents. By then the member is signed in.
 */
export async function resumeGoogleSignIn() {
  const verifier = takeReturn();
  if (currentSession()) return;
  if (!verifier) throw new ApiError(400, "That Google sign-in has expired. Start it again.", "GOOGLE_EXPIRED");
  await finishGoogleSignIn(verifier);
}

export async function signInWithGoogle(expoGo = false) {
  if (!googleAuth) throw new ApiError(503, "Google sign-in isn’t available in this version of the app.", "NOT_CONFIGURED");
  if (browserOpen) throw new Cancelled();
  browserOpen = true;
  try {
    const preview = __DEV__ && expoGo && webUrl === "http://localhost:3000";
    const callback = new URL(preview ? "/mobile-auth/return?preview=expo" : "/mobile-auth/return", webUrl).href;
    const returnUrl = preview ? previewReturnUrl : googleReturnUrl;
    const response = await authRequest("/sign-in/social", { body: { provider: "google", callbackURL: callback, errorCallbackURL: callback, disableRedirect: true } });
    if (!response.ok) throw authError(response);
    const start = safeStart((response.data as { url?: unknown } | null)?.url);
    const cookie = challengeCookie(response.setCookie);
    if (!start || !cookie) throw new ApiError(502, "Google sign-in couldn’t start. Try again.", "GOOGLE_START");
    // Saved because Android may close the app while the browser is in front.
    await SecureStore.setItemAsync(challengeKey, JSON.stringify({ cookie, expiresAt: Date.now() + lifetime }));
    const result = await WebBrowser.openAuthSessionAsync(start, returnUrl);
    if (result.type !== "success" || !("url" in result)) {
      await takeChallenge();
      throw new Cancelled();
    }
    const verifier = returnVerifier(result.url.startsWith(returnUrl + "?") ? googleReturnUrl + result.url.slice(returnUrl.length) : "");
    if (!verifier) {
      await takeChallenge();
      throw new ApiError(400, "Google sign-in didn’t finish. Try again.", "GOOGLE_RETURN");
    }
    await finishGoogleSignIn(verifier);
  } finally {
    browserOpen = false;
  }
}
