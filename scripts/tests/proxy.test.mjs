// How the app meets the website's proxy as it is checked in today, and as it would be with bearer support.
import assert from "node:assert/strict";
import test, { after } from "node:test";
import { createMock } from "../mock-api.mjs";
import { startApp } from "./app.mjs";

const today = createMock();
const origin = await today.listen();
const app = await startApp({ base: "/api/shelf", bearer: true, proxyBearer: true });
after(() => Promise.all([today.close(), app.mock.close()]));

async function token() {
  const signIn = await fetch(origin + "/auth/sign-in/email", { method: "POST", headers: { Origin: "http://localhost:3000", "Content-Type": "application/json" }, body: JSON.stringify({ email: "riya@example.com", password: "shelfhub" }) });
  const cookie = signIn.headers.get("set-cookie").split(";")[0];
  return { cookie, bearer: "Bearer " + (await (await fetch(origin + "/auth/token", { headers: { Cookie: cookie } })).json()).token };
}

test("today's proxy serves guests, drops a valid bearer token and refuses writes without the site's Origin", async () => {
  const { bearer, cookie } = await token();
  const headers = { Authorization: bearer };
  assert.equal((await fetch(origin + "/api/shelf/explore")).status, 200);
  const note = await (await fetch(origin + "/api/shelf/notes/n0", { headers })).json();
  assert.equal(note.signedIn, false, "a signed-in member is seen as a guest");
  assert.equal((await fetch(origin + "/api/shelf/auth/me", { headers })).status, 401);
  assert.equal((await fetch(origin + "/api/shelf/notes/n0/like?enabled=true", { method: "PUT", headers })).status, 403);
  assert.equal((await fetch(origin + "/api/shelf/auth/me", { headers: { Cookie: cookie } })).status, 200);
  today.faults.rejectTokens = true;
  assert.equal((await fetch(origin + "/api/shelf/auth/me", { headers: { Cookie: cookie } })).status, 502, "Spring's 401 arrives as 502");
  today.faults.rejectTokens = false;
});

test("a bearer-capable proxy carries the whole session, including a refresh after 401", async () => {
  await app.session.signIn("riya@example.com", "shelfhub");
  assert.equal((await app.api("/auth/me")).displayName, "Riya Sen");
  app.mock.rotateKeys();
  await app.api("/notes/n1/bookmark?enabled=true", { method: "PUT" });
  assert.ok((await app.api("/saved-notes?offset=0")).some(row => row.id === "n1"));
});

test("malformed authorization is refused, never downgraded to a guest", async () => {
  for (const value of ["Bearer", "Bearer nonsense", "Basic abc"]) {
    assert.equal((await fetch(app.origin + "/api/shelf/explore", { headers: { Authorization: value } })).status, 401, value);
  }
});
