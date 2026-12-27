import assert from "node:assert/strict";
import test, { after } from "node:test";
import { load, pdfFile, startApp } from "./app.mjs";

const { mock, session } = await startApp();
const { uploadFile } = await load("lib/uploads.ts");
const big = 20 * 1024 ** 2;
after(() => mock.close());
await session.signIn("riya@example.com", "shelfhub");
const puts = () => mock.seen.requests.filter(request => request.method === "PUT" && request.path.startsWith("/storage/")).length;

test("a dropped part and an expired link are retried", async () => {
  mock.faults.partFails = 1;
  mock.faults.partExpired = 1;
  assert.ok(await uploadFile(pdfFile(big), {}));
});

test("a lost confirmation is repeated without sending the file again", async () => {
  mock.faults.completeFails = 1;
  const before = puts();
  assert.ok(await uploadFile(pdfFile(big), {}));
  assert.equal(puts() - before, 3);
});
