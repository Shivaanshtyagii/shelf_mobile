// The owner's whole path through the app's real client code, against the local mock.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test, { after } from "node:test";
import { toasts } from "../test-native.mjs";
import { load, pdfFile, photoFile, startApp, startClassifier, storedSession } from "./app.mjs";

const { mock, origin, session, api, ApiError } = await startApp();
const { saveListing } = await load("features/listings/save.ts");
const { draftFrom } = await load("features/listings/draft.ts");
const files = await load("lib/note-files.ts");
const { queryClient } = await load("lib/query-client.ts");
after(() => { queryClient.clear(); return mock.close(); });
let score = 0;
await startClassifier(() => score);

const notes = (changes = {}) => ({
  ...draftFrom(), title: "Waves and optics", description: "Short notes.", materialType: "NOTES", examName: "JEE Main", subject: "Physics", topics: ["Waves"], ...changes,
});
const item = (changes = {}) => ({ ...draftFrom(), scope: "CAMPUS_MARKETPLACE", title: "Desk lamp", description: "Works.", pickupLocation: "Library", ...changes });
const status = wanted => error => error instanceof ApiError && error.status === wanted;

test("sign up, verify, publish, discover, save, comment, read, sign out, relaunch", async () => {
  const email = "journey@example.com", password = "a-long-password";
  await session.signUp("Journey Tester", email, password);
  await session.verifyEmail(email, "123456");
  await session.signIn(email, password);

  const steps = [];
  const saved = await saveListing({ draft: notes(), files: [pdfFile()], publish: true }, new Map(), { onProgress: step => steps.push(step.label) });
  assert.equal(saved.status, "PENDING");
  assert.deepEqual([...new Set(steps)], ["Checking the details", "Looking for explicit content", "Uploading", "Checking the file", "Publishing"]);
  assert.ok(!(await api("/explore?q=waves")).items.some(row => row.id === saved.id), "nothing appears before its check");

  await api("/listings/mine?drafts=false"); // The mock finishes the check after it is first seen here.
  const found = (await api("/explore?q=waves")).items.find(row => row.id === saved.id);
  assert.equal(found.title, "Waves and optics");
  const detail = await api("/notes/" + saved.id);
  assert.equal(detail.owned, true);

  await api("/notes/n1/bookmark?enabled=true", { method: "PUT" });
  assert.deepEqual((await api("/saved-notes?offset=0")).map(row => row.id), ["n1"]);
  await api("/notes/n1/comments", { method: "POST", body: { content: "Clear and short.", parentId: null } });
  assert.ok((await api("/notes/n1/comments")).comments.some(row => row.content === "Clear and short."));

  const path = await files.readableFile(detail.note, detail.owned);
  assert.ok(readFileSync(path).subarray(0, 5).equals(Buffer.from("%PDF-")));

  queryClient.setQueryData(["member"], { id: "someone" });
  await session.signOut();
  assert.equal(queryClient.getQueryData(["member"]), undefined);
  assert.equal(storedSession(), undefined);
  const relaunched = await load("lib/session.ts?again");
  await relaunched.restoreSession();
  assert.equal(relaunched.currentSession(), null);
  assert.equal((await api("/notes/" + saved.id)).owned, false);
  await assert.rejects(api("/saved-notes?offset=0"), status(401));
  assert.deepEqual(mock.seen.leaks, []);
});

test("an owner reads a paid note in full, everyone else gets the preview, and sign-out removes the copy", async () => {
  await session.signIn("arjun@example.com", "shelfhub");
  const { note, owned } = await api("/notes/n3");
  assert.equal(owned, true);
  assert.equal((await api("/notes/n4")).note.priceMinor > 0, true);
  const paid = (await api("/notes/n4")).note;
  assert.ok((await files.readableFile(note, owned)).includes("full"));
  const own = await files.readableFile(paid, true);
  assert.ok(own.includes("private"));
  await session.signOut();
  assert.equal(existsSync(own), false);
  assert.ok((await files.readableFile(paid, false)).includes("preview"));
  assert.equal((await fetch(`${origin}/api/notes/n4/download`, { redirect: "manual" })).status, 403);
});

test("drafts, edits and stale revisions", async () => {
  await session.signIn("riya@example.com", "shelfhub");
  const receipts = new Map();
  const draft = await saveListing({ draft: notes({ title: "Half done" }), files: [], publish: false }, receipts);
  assert.equal(draft.status, "DRAFT");
  const file = pdfFile();
  const published = await saveListing({ draft: draftFrom(draft), original: draft, files: [file], publish: true }, receipts);
  assert.equal(published.id, draft.id);
  await assert.rejects(saveListing({ draft: draftFrom(draft), original: draft, files: [], publish: false }, receipts), status(409));
  await api("/listings/" + draft.id, { method: "DELETE" });
  await assert.rejects(api("/listings/" + draft.id), status(404));
  await assert.rejects(api("/listings/n0"), status(404), "someone else's listing can't be opened for editing");
});

test("photos of an item keep their order and carry what this phone saw", async () => {
  score = 0.12;
  const photos = [photoFile(), photoFile(), photoFile()];
  const saved = await saveListing({ draft: item(), files: photos, publish: true }, new Map());
  assert.equal(saved.extraPhotoCount, 2);
  const stored = mock.listings.find(row => row.id === saved.id);
  assert.equal(stored.clientSignals.length, 3);
  assert.ok(stored.clientSignals.every(signal => signal.maxScore === 0.12 && !signal.clientFlagHint && signal.scannerVersion === "NSFWJS-MobileNetV2"));
  score = 0;
});

test("refused words stop before any upload, and a rejected file never becomes a listing", async () => {
  const before = mock.listings.length, uploads = mock.files.size;
  await assert.rejects(saveListing({ draft: notes({ title: "hentai" }), files: [pdfFile()], publish: true }, new Map()), /not allowed/);
  assert.equal(mock.files.size, uploads);
  await assert.rejects(saveListing({ draft: notes(), files: [pdfFile(2000, "REJECTME")], publish: true }, new Map()), /malware/);
  await assert.rejects(saveListing({ draft: notes(), files: [], publish: true }, new Map()), /Attach the notes/);
  assert.equal(mock.listings.length, before);
});

test("a lost answer to a new listing sends the member to look, and repeating it can't publish the file twice", async () => {
  mock.faults.listingCreateLost = 1;
  const input = { draft: notes({ title: "Lost answer" }), files: [pdfFile()], publish: true }, receipts = new Map();
  await assert.rejects(saveListing(input, receipts), error => error.code === "MAYBE_SAVED");
  await assert.rejects(saveListing(input, receipts), status(400));
  assert.equal(mock.listings.filter(row => row.title === "Lost answer").length, 1);
});

test("messages, receipts and attachments between two members", async () => {
  const { uploadForm } = await load("lib/uploads.ts");
  const { File } = await import("../test-native.mjs");
  const file = pdfFile();
  const attachment = await uploadForm(new File(file.uri), file, {});
  await api("/messages/m1", { method: "POST", body: { body: "Here it is", attachment, filename: "Notes.pdf" } });
  await session.signOut();
  await session.signIn("arjun@example.com", "shelfhub");
  const [latest] = await api("/messages/m0");
  assert.equal(latest.filename, "Notes.pdf");
  assert.ok(existsSync(await files.messageFile(latest.id, "../../Notes.pdf")));
  await api("/messages/m0/read?through=" + latest.id, { method: "POST" });
  assert.equal(await api("/messages/unread"), 0);
  await session.signOut();
  await session.signIn("outsider@example.com", "shelfhub");
  await assert.rejects(files.messageFile(latest.id, "Notes.pdf"), status(404));
  assert.deepEqual(mock.seen.leaks, []);
});

test("a session that ends on the server clears private data and says why", async () => {
  queryClient.setQueryData(["messages", "inbox", ""], { entries: [{ body: "private" }] });
  mock.revoke("outsider@example.com");
  await assert.rejects(api("/auth/me"));
  assert.equal(queryClient.getQueryData(["messages", "inbox", ""]), undefined);
  assert.match(toasts.at(-1), /session ended/);
});
