// A release build signs in through the website, so a phone that can't reach Neon still works.
import assert from "node:assert/strict";
import test from "node:test";
import "../test-native.mjs";
import { load } from "./app.mjs";

globalThis.__DEV__ = false;
Object.assign(process.env, {
  EXPO_PUBLIC_API_URL: "https://shelfhub.in/api/shelf", EXPO_PUBLIC_WEB_URL: "https://shelfhub.in",
  EXPO_PUBLIC_AUTH_URL: "https://neon.example/auth", EXPO_PUBLIC_PROXY_BEARER: "true",
});
const session = await load("lib/session.ts");
const signedIn = () => new Response("{}", { headers: { "Content-Type": "application/json", "Set-Cookie": "neon-auth.session_token=abc; HttpOnly" } });

function network(t, answer) {
  const asked = [];
  t.mock.method(globalThis, "fetch", async url => { asked.push(String(url)); return answer(new URL(url)); });
  return asked;
}

test("sign-in works through the website when Neon can't be reached", async t => {
  const asked = network(t, url => {
    if (url.host === "neon.example") throw new TypeError("Network request failed");
    return signedIn();
  });
  await session.signIn("a@example.com", "password");
  assert.ok(session.currentSession());
  assert.deepEqual(asked, ["https://shelfhub.in/api/mobile-auth/sign-in/email"]);
  await session.signOut();
});

test("a website without the relay leads to Neon directly", async t => {
  const asked = network(t, url => url.host === "neon.example" ? signedIn() : new Response("<html>", { status: 404 }));
  await session.signIn("a@example.com", "password");
  assert.deepEqual(asked.map(url => new URL(url).host), ["shelfhub.in", "neon.example"]);
  await session.signOut();
});

test("a refused password is not sent a second time", async t => {
  const asked = network(t, () => Response.json({ code: "INVALID_EMAIL_OR_PASSWORD" }, { status: 401 }));
  await assert.rejects(session.signIn("a@example.com", "wrong"), /don’t match/);
  assert.equal(asked.length, 1);
});
