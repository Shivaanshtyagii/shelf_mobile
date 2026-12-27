import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { after } from "node:test";
import { readEnvironment } from "../../src/lib/environment.ts";
import { checkEnv } from "../check-env.mjs";

const folder = mkdtempSync(join(tmpdir(), "shelfhub-env-"));
after(() => rmSync(folder, { recursive: true }));
const auth = "https://ep-fixture.neonauth.example.com/neondb/auth";

test("a release defaults to production and keeps accounts off until they can work", () => {
  const { environment, problems } = readEnvironment({}, false);
  assert.deepEqual(problems, []);
  assert.equal(environment.apiUrl, "https://shelfhub.in/api/shelf");
  assert.equal(environment.memberGap, "auth-url");
  assert.equal(readEnvironment({ EXPO_PUBLIC_AUTH_URL: auth }, false).environment.memberGap, "proxy-bearer");
  const ready = readEnvironment({ EXPO_PUBLIC_AUTH_URL: auth, EXPO_PUBLIC_PROXY_BEARER: "true" }, false).environment;
  assert.equal(ready.memberGap, undefined);
  assert.equal(ready.googleAuth, false);
});

test("a release refuses local, insecure and mixed addresses", () => {
  for (const env of [
    { EXPO_PUBLIC_API_URL: "http://localhost:8787/api" }, { EXPO_PUBLIC_API_URL: "https://192.168.1.4/api" }, { EXPO_PUBLIC_API_URL: "http://shelfhub.in/api/shelf" },
    { EXPO_PUBLIC_WEB_URL: "https://dev.example.com" }, { EXPO_PUBLIC_AUTH_URL: "http://localhost:8787/auth" }, { EXPO_PUBLIC_API_URL: "https://user:pass@shelfhub.in/api/shelf" },
    { EXPO_PUBLIC_GOOGLE_AUTH: "yes" }, { EXPO_PUBLIC_API_URL: "shelfhub.in" },
  ]) assert.ok(readEnvironment(env, false).problems.length, JSON.stringify(env));
});

test("development stays local and can't write to production", () => {
  const { environment, problems } = readEnvironment({}, true);
  assert.deepEqual(problems, []);
  assert.equal(environment.apiUrl, "http://localhost:8080/api");
  assert.ok(readEnvironment({ EXPO_PUBLIC_API_URL: "https://shelfhub.in/api/shelf" }, true).problems.length);
});

test("each build reads its own file, and a secret in a public name is an error", () => {
  writeFileSync(join(folder, ".env.development.local"), "EXPO_PUBLIC_API_URL=http://localhost:8080/api\n");
  writeFileSync(join(folder, ".env.production.local"), `EXPO_PUBLIC_AUTH_URL=${auth}\n`);
  assert.deepEqual(checkEnv("production", folder, {}).problems, []);
  assert.equal(checkEnv("production", folder, {}).sources.EXPO_PUBLIC_API_URL, undefined);
  assert.equal(checkEnv("development", folder, {}).sources.EXPO_PUBLIC_AUTH_URL, undefined);
  assert.ok(checkEnv("production", folder, { EXPO_PUBLIC_R2_SECRET: "x" }).problems.some(text => text.includes("server secret")));
});
