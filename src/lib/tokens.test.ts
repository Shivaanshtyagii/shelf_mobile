import assert from "node:assert/strict";
import test from "node:test";
import { jwtExpiry, sessionCookie } from "./tokens.ts";

test("keeps only the session cookie from a combined Set-Cookie header", () => {
  const header = "__Secure-neon-auth.session_challenge=abc; Path=/, __Secure-neon-auth.session_token=t0k.en%3D; Path=/; HttpOnly";
  assert.equal(sessionCookie(header), "__Secure-neon-auth.session_token=t0k.en%3D");
  assert.equal(sessionCookie("other=1"), undefined);
  assert.equal(sessionCookie(null), undefined);
});

test("reads JWT expiry and treats unreadable tokens as expired", () => {
  const payload = Buffer.from(JSON.stringify({ exp: 1_800_000_000, name: "Zoë??>>" })).toString("base64url");
  assert.equal(jwtExpiry("h." + payload + ".s"), 1_800_000_000_000);
  assert.equal(jwtExpiry("garbage"), 0);
});
