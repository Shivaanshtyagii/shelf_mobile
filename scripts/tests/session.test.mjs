import assert from "node:assert/strict";
import test, { after, beforeEach } from "node:test";
import { browser, secureStore } from "../test-native.mjs";
import { load, startApp, storedSession } from "./app.mjs";

const { mock, session, api, privateLink, ApiError, Cancelled } = await startApp();
const google = await load("lib/google.ts");
after(() => mock.close());

beforeEach(async () => {
  Object.assign(mock.faults, { rejectTokens: false, tokenDown: 0, html: 0 });
  Object.assign(secureStore, { failDelete: false, delay: 0 });
  await session.signOut();
});

const failsWith = (status, code) => error => error instanceof ApiError && error.status === status && (code === undefined || error.code === code);
const riya = () => session.signIn("riya@example.com", "shelfhub");

test("many requests at once share one token", async () => {
  await riya();
  const before = mock.seen.mints;
  await Promise.all(Array.from({ length: 8 }, () => api("/auth/me")));
  assert.equal(mock.seen.mints, before + 1);
});

test("a token refused once is replaced without a prompt", async () => {
  await riya();
  await api("/auth/me");
  mock.rotateKeys();
  assert.equal((await api("/auth/me")).displayName, "Riya Sen");
});

test("a token refused twice reports a setup fault and keeps the session", async () => {
  await riya();
  mock.faults.rejectTokens = true;
  await assert.rejects(api("/auth/me"), failsWith(401, "SESSION_REFUSED"));
  assert.ok(session.currentSession());
});

test("a session revoked elsewhere signs this phone out", async () => {
  await riya();
  await api("/auth/me");
  const reasons = [], stop = session.onSessionEnd(reason => reasons.push(reason));
  mock.revoke("riya@example.com");
  // Cancelled, not an error on screen: the one message people see is "Your session ended".
  await assert.rejects(api("/auth/me"), Cancelled);
  stop();
  assert.deepEqual(reasons, ["expired"]);
  assert.equal(session.currentSession(), null);
  assert.equal(storedSession(), undefined);
});

test("an auth outage does not sign anyone out", async () => {
  await riya();
  mock.faults.tokenDown = 1;
  await assert.rejects(api("/auth/me"), failsWith(503));
  assert.ok(session.currentSession());
  await api("/auth/me");
});

test("signing out cancels running requests and survives a slow or failing keychain", async () => {
  await riya();
  const pending = api("/auth/me");
  const ended = session.signOut();
  await assert.rejects(pending, Cancelled);
  assert.deepEqual(await ended, { revoked: true });

  secureStore.failDelete = true;
  await riya();
  await session.signOut();
  assert.equal(storedSession(), "", "blanked when it can't be deleted");
  await session.restoreSession();
  assert.equal(session.currentSession(), null);
});

test("signing out offline still ends the session here and says the server wasn't told", async t => {
  await riya();
  t.mock.method(globalThis, "fetch", async () => { throw new TypeError("Network request failed"); });
  assert.deepEqual(await session.signOut(), { revoked: false });
  assert.equal(session.currentSession(), null);
});

test("switching accounts never reuses the previous member's token", async () => {
  await riya();
  assert.equal((await api("/auth/me")).id, "m0");
  await session.signOut();
  await session.signIn("arjun@example.com", "shelfhub");
  assert.equal((await api("/auth/me")).id, "m1");
});

test("relaunching restores the session, and only from this environment's key", async () => {
  await riya();
  secureStore.entries.set("shelfhub.session", "from-an-older-build");
  const relaunched = await load("lib/session.ts?relaunch");
  await relaunched.restoreSession();
  assert.equal(relaunched.currentSession(), session.currentSession());
  assert.ok(!secureStore.entries.has("shelfhub.session"));
});

test("wrong password, unverified email, taken email and wrong code have plain messages", async () => {
  await assert.rejects(session.signIn("riya@example.com", "nope"), /don’t match/);
  await assert.rejects(session.signUp("A", "taken@example.com", "long-enough"), /already an account/);
  assert.deepEqual(await session.signUp("New Person", "person@example.com", "long-enough"), { signedIn: false, verified: false });
  await assert.rejects(session.signIn("person@example.com", "long-enough"), failsWith(403, "EMAIL_NOT_VERIFIED"));
  await assert.rejects(session.verifyEmail("person@example.com", "000000"), /code isn’t right/);
  await session.verifyEmail("person@example.com", "123456");
  await session.signIn("person@example.com", "long-enough");
  assert.equal((await api("/auth/me")).verified, true);
});

test("a Wi-Fi sign-in page is not mistaken for an answer", async () => {
  mock.faults.html = 1;
  await assert.rejects(api("/explore"), /network didn’t reach/);
});

test("a private link comes back without following it or sending the token to storage", async () => {
  await riya();
  const link = await privateLink("/notes/n0/download");
  assert.match(link, /\/storage\//);
  assert.deepEqual(mock.seen.leaks, []);
});

test("Google signs in once, and a replayed or forged return does nothing", async () => {
  let returned;
  browser.open = async url => {
    const answer = await fetch(url, { redirect: "manual" });
    returned = answer.headers.get("location");
    return { type: "success", url: returned };
  };
  await google.signInWithGoogle();
  assert.ok(session.currentSession());
  await api("/auth/me");
  await session.signOut();

  await assert.rejects(google.finishGoogleSignIn(google.returnVerifier(returned)), failsWith(400, "GOOGLE_EXPIRED"));
  browser.open = async () => ({ type: "success", url: "shelfhub://auth/google?neon_auth_session_verifier=forged-verifier" });
  await assert.rejects(google.signInWithGoogle(), failsWith(502, "GOOGLE_NO_SESSION"));
  assert.equal(session.currentSession(), null);
});

test("closing the Google page is a quiet cancel that leaves no challenge behind", async () => {
  browser.open = async () => ({ type: "cancel" });
  await assert.rejects(google.signInWithGoogle(), Cancelled);
  assert.ok(![...secureStore.entries.keys()].some(key => key.includes("google")));
  assert.equal(google.isGoogleSignInOpen(), false);
});

/** Waits until the keychain is in the middle of saving something. */
async function savingStarts() {
  for (let i = 0; i < 1000 && !secureStore.saving; i++) await new Promise(resolve => setTimeout(resolve, 1));
  assert.ok(secureStore.saving, "a save should be under way");
}

/** Approves in the pretend browser and answers with the address it was sent back to. */
async function approve(url) {
  return (await fetch(url, { redirect: "manual" })).headers.get("location");
}

/** Starts Google, then loses the app while the browser is open. Answers with the link that opens it again. */
async function returnAfterRestart() {
  let link, kept;
  browser.open = async url => {
    link = await approve(url);
    kept = [...secureStore.entries].find(([key]) => key.includes("google"));
    return { type: "dismiss" };
  };
  await assert.rejects(google.signInWithGoogle(), Cancelled);
  secureStore.entries.set(...kept); // The closed app never got to clear it.
  return link;
}

const exchanges = () => mock.seen.requests.filter(request => request.path === "/auth/get-session").length;

test("signing out while a sign-in is on its way keeps the member out", async () => {
  const signingIn = riya();
  await session.signOut();
  await assert.rejects(signingIn, Cancelled);
  assert.equal(session.currentSession(), null);
  assert.equal(storedSession(), undefined);
});

test("signing out while the keychain is still saving leaves nothing behind", async () => {
  secureStore.delay = 40;
  const signingIn = riya();
  const refused = assert.rejects(signingIn, Cancelled);
  await savingStarts();
  await session.signOut();
  await refused;
  assert.equal(session.currentSession(), null);
  assert.equal(storedSession(), undefined);
  await session.restoreSession();
  assert.equal(session.currentSession(), null, "a relaunch stays signed out");
});

test("signing out while Google's session is being saved leaves nothing behind", async () => {
  browser.open = async url => {
    const link = await approve(url);
    secureStore.delay = 40;
    return { type: "success", url: link };
  };
  const refused = assert.rejects(google.signInWithGoogle(), Cancelled);
  // The challenge is saved before the browser opens. Only the session is saved slowly.
  while (secureStore.delay === 0) await new Promise(resolve => setTimeout(resolve, 1));
  await savingStarts();
  await session.signOut();
  await refused;
  assert.equal(session.currentSession(), null);
  assert.equal(storedSession(), undefined);
});

test("Expo Go uses the local preview callback, and comes back to Expo Go", async () => {
  const opened = [];
  browser.open = async (url, returnUrl) => {
    const link = await approve(url);
    opened.push([link.split("?")[0], returnUrl]);
    return { type: "success", url: link };
  };
  await google.signInWithGoogle(true);
  assert.ok(session.currentSession());
  await session.signOut();
  await google.signInWithGoogle();
  assert.deepEqual(opened, [
    ["exp://127.0.0.1:8081/--/auth/google", "exp://127.0.0.1:8081/--/auth/google"],
    ["shelfhub://auth/google", "shelfhub://auth/google"],
  ]);
});

test("a return link that reopens the app signs in with a single exchange", async () => {
  const link = await returnAfterRestart();
  const before = exchanges();
  assert.equal(google.returnRoute(link, true), "/auth/google", "the route never carries the verifier");
  const results = await Promise.allSettled([google.resumeGoogleSignIn(), google.resumeGoogleSignIn()]);
  assert.deepEqual(results.map(result => result.status), ["fulfilled", "rejected"]);
  assert.equal(exchanges(), before + 1);
  assert.equal((await api("/auth/me")).email, "google@example.com");
});

test("the same link delivered again to a signed-in member changes nothing", async () => {
  const link = await returnAfterRestart();
  google.returnRoute(link, true);
  await google.resumeGoogleSignIn();
  const member = session.currentSession(), before = exchanges();
  google.returnRoute(link, true);
  await google.resumeGoogleSignIn();
  assert.equal(session.currentSession(), member);
  assert.equal(exchanges(), before);
  assert.equal(google.takeReturn(), undefined, "the old verifier is dropped");
});

test("a waiting browser call keeps its return link, and other links pass through", async () => {
  let route;
  browser.open = async url => {
    const link = await approve(url);
    route = google.returnRoute(link, false);
    return { type: "success", url: link };
  };
  await google.signInWithGoogle();
  assert.equal(route, null);
  assert.equal(google.takeReturn(), undefined);

  const name = "neon_auth_session_verifier";
  assert.equal(google.returnRoute("shelfhub://notes/n0", true), "shelfhub://notes/n0");
  assert.equal(google.returnRoute(`exp://127.0.0.1:8081/--/auth/google?${name}=abcdefgh1`, true), "/auth/google");
  assert.equal(google.takeReturn(), "abcdefgh1");
  // A malformed return still loses its query before it can become a route.
  assert.equal(google.returnRoute(`shelfhub://auth/google/x?${name}=abcdefgh1`, true), "/auth/google");
  assert.equal(google.takeReturn(), undefined);
});

test("only the exact return address yields a verifier", () => {
  const name = "neon_auth_session_verifier";
  assert.equal(google.returnVerifier(`shelfhub://auth/google?${name}=abcdefgh1`), "abcdefgh1");
  for (const link of [
    `https://auth/google?${name}=abcdefgh1`, `shelfhub://evil/google?${name}=abcdefgh1`, `shelfhub://auth/google/x?${name}=abcdefgh1`,
    `shelfhub://auth/google?${name}=abcdefgh1&${name}=abcdefgh2`, `shelfhub://auth/google?error=access_denied&${name}=abcdefgh1`, "shelfhub://auth/google", "nonsense",
  ]) assert.equal(google.returnVerifier(link), undefined, link);
});

test("when sign-in can't be reached, public notes still load and the message names sign-in", async t => {
  await riya();
  const real = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (String(url).includes("/auth/token")) throw new TypeError("Network request failed");
    return real(url, options);
  });
  assert.ok((await api("/explore?page=0&size=20", { guests: true })).items.length);
  await assert.rejects(api("/auth/me"), failsWith(503, "AUTH_UNREACHABLE"));
  assert.ok(session.currentSession(), "still signed in");
});

test("a sign-in server that never answers delays public notes only briefly", async t => {
  await riya();
  const real = globalThis.fetch;
  let release;
  t.mock.method(globalThis, "fetch", (url, options) => String(url).includes("/auth/token")
    ? new Promise((_, reject) => { release = () => reject(new TypeError("gone")); }) : real(url, options));
  assert.equal(await session.optionalToken(20), undefined);
  release();
});

test("repeated failures stop asking the sign-in server, then try again after the wait", async t => {
  await riya();
  let now = Date.now(), calls = 0, down = true;
  t.mock.method(Date, "now", () => now);
  const real = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (String(url).includes("/auth/token")) { calls++; if (down) throw new TypeError("Network request failed"); }
    return real(url, options);
  });
  for (let i = 0; i < 20; i++) await assert.rejects(api("/auth/me"), failsWith(503, "AUTH_UNREACHABLE"));
  assert.equal(calls, 3);
  assert.ok((await api("/explore?page=0&size=20", { guests: true })).items.length, "public notes still load");
  assert.equal(calls, 3);
  now += 10_001;
  await assert.rejects(api("/auth/me"));
  await assert.rejects(api("/auth/me"));
  assert.equal(calls, 4, "one more try, then a longer wait");
  now += 20_001;
  down = false;
  assert.equal((await api("/auth/me")).displayName, "Riya Sen");
  assert.equal(calls, 5);
});
