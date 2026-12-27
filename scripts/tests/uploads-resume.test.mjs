import assert from "node:assert/strict";
import test, { after } from "node:test";
import { load, pdfFile, startApp } from "./app.mjs";

const { mock, session, ApiError } = await startApp();
const { uploadFile } = await load("lib/uploads.ts");
const big = 20 * 1024 ** 2;
after(() => mock.close());
await session.signIn("riya@example.com", "shelfhub");
const puts = () => mock.seen.requests.filter(request => request.method === "PUT" && request.path.startsWith("/storage/")).length;

test("an interrupted upload continues from the part it reached", async () => {
  const file = pdfFile(big), receipt = {};
  let stopped = false;
  await assert.rejects(uploadFile(file, receipt, { onProgress: sent => {
    if (sent > 0 && !stopped) { stopped = true; mock.faults.storageDown = true; }
  } }), error => error instanceof ApiError && error.code === "INTERRUPTED");
  assert.equal(receipt.etags.length, 1);
  mock.faults.storageDown = false;
  const before = puts();
  await uploadFile(file, receipt);
  assert.equal(puts() - before, 2);
});
