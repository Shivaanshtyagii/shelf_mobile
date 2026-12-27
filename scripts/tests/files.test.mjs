// Several screens can ask for the same or a like-named file at once. Each has to get its own complete one.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import test, { after, beforeEach } from "node:test";
import { Paths } from "../test-native.mjs";
import { holdAnswers, load, startApp } from "./app.mjs";

const { mock, session, api } = await startApp();
const files = await load("lib/note-files.ts");
const { Cancelled } = await load("lib/errors.ts");
const { queryClient } = await load("lib/query-client.ts");
after(() => { queryClient.clear(); return mock.close(); });

const read = uri => readFileSync(uri, "latin1");
const transfers = async work => { const before = mock.seen.requests.length; await work(); return mock.seen.requests.slice(before).filter(request => request.path.startsWith("/storage/")).length; };
const leftovers = () => readdirSync(Paths.cache.uri, { recursive: true }).filter(name => name.endsWith(".part"));
const pause = () => new Promise(resolve => setTimeout(resolve, 40));
const note = async (id, changes) => ({ ...(await api("/notes/" + id)).note, ...changes });
const as = async email => { if (session.currentSession()) await session.signOut(); await session.signIn(email, "shelfhub"); };

beforeEach(async () => { if (session.currentSession()) await session.signOut(); mock.faults.storageDown = false; });

test("reading, printing twice and reading again at once is one transfer, and every copy is whole", async () => {
  const first = await note("n0");
  let uris;
  const release = holdAnswers("/published/n0/file");
  assert.equal(await transfers(async () => {
    const running = Promise.all([files.readableFile(first), files.printableFile(first), files.printableFile(first), files.readableFile(first)]);
    await pause();
    release();
    uris = await running;
  }), 1);
  assert.deepEqual([uris[0], uris[1]], [uris[3], uris[2]]);
  assert.notEqual(uris[0], uris[1]);
  for (const uri of uris) assert.ok(read(uri).endsWith("%%EOF") && read(uri).includes(first.title.slice(0, 10)));
  assert.deepEqual(leftovers(), []);
});

test("two notes with one title keep their own files, when saving and when printing", async () => {
  const [one, two] = [await note("n0", { title: "Unit 1" }), await note("n1", { title: "Unit 1" })];
  const uris = await Promise.all([files.downloadedFile(one), files.downloadedFile(two), files.printableFile(one), files.printableFile(two)]);
  assert.equal(new Set(uris).size, 4);
  assert.ok(uris.every(uri => uri.endsWith("/Unit 1.pdf")), "the name someone sees stays readable");
  assert.deepEqual(uris.map(uri => read(uri).includes("Rotational")), [true, false, true, false]);
  assert.deepEqual(uris.map(uri => read(uri).includes("Organic")), [false, true, false, true]);
});

test("a new revision never replaces a file that another app may still be reading", async () => {
  const old = await note("n0"), fresh = { ...old, revision: old.revision + 1 };
  const [before] = [await files.printableFile(old)];
  const bytes = read(before);
  const stored = mock.files.get("seed-0"), kept = stored.data;
  stored.data = Buffer.from("%PDF-1.4 second edition");
  const after = await files.printableFile(fresh);
  stored.data = kept;
  assert.match(read(after), /second edition/);
  assert.equal(read(before), bytes);
});

test("photos of two items with one title stay apart", async () => {
  const [one, two] = ["i1", "i2"].map(id => ({ id, title: "Lamp", publishedAt: "2026-12-01T00:00:00Z" }));
  const uris = await Promise.all([files.downloadedPhoto(one, 0), files.downloadedPhoto(two, 0), files.downloadedPhoto(one, 1)]);
  assert.equal(new Set(uris.map(read)).size, 3);
  assert.ok(uris[0].endsWith("/Lamp 1.jpg") && uris[1].endsWith("/Lamp 1.jpg"));
  assert.notEqual(await files.downloadedPhoto({ ...one, publishedAt: "2026-12-02T00:00:00Z" }, 0), uris[0]);
});

test("a failed transfer leaves nothing behind, spares other files, and works the next time", async () => {
  const kept = await files.downloadedFile(await note("n5"));
  const next = await note("n6");
  mock.faults.storageDown = true;
  const failed = await Promise.allSettled([files.readableFile(next), files.printableFile(next), files.downloadedFile(next)]);
  assert.ok(failed.every(result => result.status === "rejected"));
  assert.deepEqual(leftovers(), []);
  assert.ok(existsSync(kept));
  mock.faults.storageDown = false;
  assert.ok(read(await files.readableFile(next)).includes("Integration"));
});

test("a preview and an owner's original are never mixed up", async () => {
  const guest = await note("n2");
  const preview = [await files.readableFile(guest, false), await files.printableFile(guest, false)];
  await as("arjun@example.com");
  const own = await Promise.all([files.readableFile(guest, true), files.printableFile(guest, true), files.downloadedFile(guest, true)]);
  assert.ok(preview.every(uri => !own.includes(uri)));
  assert.ok(own.every(uri => /of 88\)/.test(read(uri))), "the owner gets every page");
  await session.signOut();
  assert.ok(own.every(uri => !existsSync(uri)));
  assert.ok(existsSync(preview[0]) && /of 5\)/.test(read(preview[0])));
});

test("signing out during a transfer cancels it, and the next member's files are not touched", async () => {
  await as("mod@example.com");
  const listing = { id: "w2", revision: 1, scope: "CAMPUS_MARKETPLACE" };
  await files.attachmentFile(listing);
  const free = await note("n0");
  const release = holdAnswers("/storage/|/download");
  const late = [files.attachmentFile(listing, 1), files.downloadedFile(free)].map(work => assert.rejects(work, error => error instanceof Cancelled));
  await pause();
  await session.signOut();
  await session.signIn("mod@example.com", "shelfhub");
  release();
  const mine = await files.attachmentFile(listing, 1);
  await Promise.all(late);
  assert.ok(existsSync(mine) && statSync(mine).size > 0);
  assert.deepEqual(leftovers(), []);
  assert.deepEqual(mock.seen.leaks, []);
});
