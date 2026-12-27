// Retries wait for real, so they live in uploads-retry and uploads-resume, which run at the same time as this file.
import assert from "node:assert/strict";
import { appendFileSync, truncateSync } from "node:fs";
import test, { after, beforeEach } from "node:test";
import { load, pdfFile, photoFile, startApp } from "./app.mjs";

const { mock, session, ApiError, Cancelled } = await startApp();
const { limits, uploadFile } = await load("lib/uploads.ts");
const big = 20 * 1024 ** 2; // Three parts, the last one short.
after(() => mock.close());
await session.signIn("riya@example.com", "shelfhub");

beforeEach(() => { mock.faults.dropEtag = false; });
const puts = () => mock.seen.requests.filter(request => request.method === "PUT" && request.path.startsWith("/storage/")).length;
const code = wanted => error => error instanceof ApiError && error.code === wanted;

test("a small PDF goes through the API, and a photo says no classifier has seen it", async () => {
  const progress = [];
  const id = await uploadFile(pdfFile(), {}, { onProgress: sent => progress.push(sent) });
  assert.equal(mock.files.get(id).kind, "PDF");
  assert.equal(mock.files.get(id).signals, undefined);
  assert.ok(progress.length);
  const photo = await uploadFile(photoFile(), {});
  assert.equal(JSON.parse(mock.files.get(photo).signals).clientFlagHint, true);
});

test("a large PDF arrives intact in parts, and storage never sees the member's token", async () => {
  const receipt = {}, before = puts();
  const id = await uploadFile(pdfFile(big), receipt);
  assert.equal(puts() - before, 3);
  assert.equal(mock.files.get(id).data.length, big);
  assert.deepEqual(mock.seen.leaks, []);
  // The finished receipt makes a repeat free.
  assert.equal(await uploadFile(pdfFile(big), receipt), id);
  assert.equal(puts() - before, 3);
});

test("a part without an ETag stops the upload", async () => {
  mock.faults.dropEtag = true;
  await assert.rejects(uploadFile(pdfFile(big), {}), code("NO_ETAG"));
});

test("a rejected PDF reports why and starts fresh next time", async () => {
  const receipt = {};
  await assert.rejects(uploadFile(pdfFile(big, "REJECTME"), receipt), code("REJECTED"));
  assert.equal(receipt.documentId, undefined);
  await assert.rejects(uploadFile(pdfFile(2000, "REJECTME"), {}), /malware/);
});

test("a file that changed or is gone never leaves the phone", async () => {
  const before = mock.seen.requests.length;
  const file = pdfFile();
  appendFileSync(file.uri, "more");
  await assert.rejects(uploadFile(file, {}), code("FILE_CHANGED"));
  await assert.rejects(uploadFile({ ...pdfFile(), uri: "/nowhere.pdf" }, {}), code("FILE_CHANGED"));
  assert.equal(mock.seen.requests.length, before);
});

test("an empty or oversized file never leaves the phone", async () => {
  const before = mock.seen.requests.length;
  const empty = pdfFile(), photo = photoFile(), pdf = pdfFile();
  // Longer files without writing their bytes.
  truncateSync(empty.uri, 0);
  truncateSync(photo.uri, limits.photo + 1);
  truncateSync(pdf.uri, limits.document + 1);
  await assert.rejects(uploadFile({ ...empty, size: 0 }, {}), code("FILE_CHANGED"));
  await assert.rejects(uploadFile({ ...photo, size: limits.photo + 1 }, {}), /up to 8 MB/);
  await assert.rejects(uploadFile({ ...pdf, size: limits.document + 1 }, {}), /up to 256 MB/);
  assert.equal(mock.seen.requests.length, before);
});

test("cancelling and signing out both stop an upload", async () => {
  const stop = new AbortController();
  await assert.rejects(uploadFile(pdfFile(big), {}, { signal: stop.signal, onProgress: () => stop.abort() }), Cancelled);
  const pending = uploadFile(pdfFile(big), {});
  setTimeout(() => session.signOut(), 30);
  await assert.rejects(pending, error => error instanceof Cancelled || error.status === 401);
});
