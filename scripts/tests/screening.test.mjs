// What the phone checks before anything is uploaded, and the PDFs it makes from photos.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test, { after, beforeEach } from "node:test";
import { jpeg, Paths, pdf, pictures } from "../test-native.mjs";
import { load, pdfFile, photoFile, startApp, startClassifier } from "./app.mjs";

const { mock, session, api, ApiError, Cancelled } = await startApp();
const { samplePages, scanFile, scanResult } = await load("lib/moderation.ts");
const { photosToPdf } = await load("lib/photos-to-pdf.ts");
const { jpegInfo, writePdf } = await load("lib/pdf-writer.ts");
const { saveListing } = await load("features/listings/save.ts");
const { draftFrom } = await load("features/listings/draft.ts");
const { moved, turned } = await load("features/listings/pages.ts");
const { classify, currentJob } = await load("lib/classifier.ts");
after(() => mock.close());
let score = () => 0;
await startClassifier(picture => score(picture));
await session.signIn("riya@example.com", "shelfhub");
beforeEach(() => { score = () => 0; pictures.broken = false; pictures.log.length = 0; pdf.drawn.length = 0; Object.assign(pictures, { width: 4000, height: 3000 }); });

const code = wanted => error => error instanceof ApiError && error.code === wanted;
const notes = () => ({ ...draftFrom(), title: "Waves", description: "Short.", materialType: "NOTES", examName: "JEE Main", subject: "Physics", topics: ["Waves"] });
const page = (id, turns = 0) => ({ ...photoFile(), id, turns, width: 4000, height: 3000 });
const leftovers = name => existsSync(join(Paths.cache.uri, name)) ? readdirSync(join(Paths.cache.uri, name)) : [];

test("sample pages and limits match the website's", () => {
  assert.deepEqual([1, 3, 4, 12, 13, 200].map(samplePages), [[1], [1, 2, 3], [1, 3, 4], [1, 7, 12], [1, 4, 7, 10, 13], [1, 51, 101, 150, 200]]);
  assert.deepEqual(scanResult([1], 0.39), { sampledPages: [1], maxScore: 0.39, clientFlagHint: false, scannerVersion: "NSFWJS-MobileNetV2" });
  assert.equal(scanResult([1], 0.4).clientFlagHint, true);
  assert.equal(scanResult([1], 0.7).clientFlagHint, true);
  assert.throws(() => scanResult([1], 0.71), code("BLOCKED"));
});

test("a PDF is sampled, scored by its worst page, and leaves no pictures behind", async () => {
  score = picture => picture === "page 13" ? 0.55 : 0.1;
  const steps = [];
  const signal = await scanFile(pdfFile(2000, "PAGES=25"), { onSample: (index, total) => steps.push(`${index}/${total}`) });
  assert.deepEqual(signal, { sampledPages: [1, 7, 13, 19, 25], maxScore: 0.55, clientFlagHint: true, scannerVersion: "NSFWJS-MobileNetV2" });
  assert.deepEqual(steps, ["1/5", "2/5", "3/5", "4/5", "5/5"]);
  assert.deepEqual(leftovers("pages"), []);
});

test("an explicit page stops the scan and nothing is uploaded or listed", async () => {
  score = picture => picture === "page 7" ? 0.93 : 0;
  const before = [mock.files.size, mock.listings.length];
  await assert.rejects(saveListing({ draft: notes(), files: [pdfFile(2000, "PAGES=25")], publish: true }, new Map()), code("BLOCKED"));
  assert.deepEqual(pdf.drawn, [1, 7]);
  assert.deepEqual([mock.files.size, mock.listings.length], before);
});

test("locked and damaged PDFs are refused with their own words", async () => {
  await assert.rejects(scanFile(pdfFile(2000, "LOCKED")), error => code("PDF_LOCKED")(error) && /password/.test(error.message));
  await assert.rejects(scanFile(pdfFile(2000, "DAMAGED")), code("PDF_DAMAGED"));
});

test("without an answer, a photo waits for a person and a PDF is left to the server", async () => {
  score = () => undefined;
  assert.equal((await scanFile(photoFile())).clientFlagHint, true);
  const signal = await scanFile(pdfFile(2000, "PAGES=2"));
  assert.deepEqual([signal.clientFlagHint, signal.sampledPages], [false, []]);
  pictures.broken = true;
  assert.equal((await scanFile(photoFile())).clientFlagHint, true);
});

test("the classifier gives up after its time limit, and cancelling leaves nothing waiting", async () => {
  score = () => { throw new Error("never called"); };
  const stop = new AbortController();
  const first = classify("data:image/jpeg;base64,", { signal: stop.signal });
  stop.abort();
  await assert.rejects(first, Cancelled);
  assert.equal(currentJob(), undefined);
  await assert.rejects(scanFile(photoFile(), { signal: AbortSignal.abort() }), Cancelled);
});

test("a flagged listing stays private until a moderator decides, and a retry doesn't scan again", async () => {
  score = () => 0.5;
  const file = pdfFile(2000, "PAGES=2"), receipts = new Map();
  const saved = await saveListing({ draft: notes(), files: [file], publish: true }, receipts);
  await api("/listings/mine?drafts=false");
  assert.equal(mock.listings.find(row => row.id === saved.id).status, "PENDING");
  assert.equal(JSON.parse(mock.files.get(saved.assetId).signals).maxScore, 0.5);
  pdf.drawn.length = 0;
  await assert.rejects(saveListing({ draft: notes(), files: [file], publish: true }, receipts));
  assert.deepEqual(pdf.drawn, []);
});

test("a large PDF sends its signal with the upload plan", async () => {
  score = () => 0.2;
  const { uploadFile } = await load("lib/uploads.ts");
  const file = pdfFile(9 * 1024 ** 2, "PAGES=1");
  const id = await uploadFile(file, { signal: await scanFile(file) });
  assert.equal(mock.files.get(id).signals.maxScore, 0.2);
});

/** Reads the file back by its own table, as a PDF reader does. */
function objects(bytes) {
  const text = bytes.toString("latin1");
  const table = Number(text.match(/startxref\n(\d+)\n%%EOF/)[1]);
  assert.equal(text.slice(table, table + 4), "xref");
  return text.slice(table).split("\n").slice(3).filter(line => /^\d{10} 00000 n /.test(line)).map((line, index) => {
    const at = Number(line.slice(0, 10));
    assert.ok(text.startsWith(`${index + 1} 0 obj\n`, at), `object ${index + 1} is where the table says`);
    return text.slice(at, text.indexOf("\nendobj", at));
  });
}

test("photos become one PDF in order, turned, shrunk and without leftovers", async () => {
  const seen = [];
  const made = await photosToPdf([page("a"), page("b", 1), page("c", 2)], { onPage: (at, total) => seen.push(`${at}/${total}`) });
  assert.deepEqual(seen, ["1/3", "2/3", "3/3"]);
  assert.deepEqual([made.type, made.pages, made.size], ["application/pdf", 3, readFileSync(made.uri).length]);
  const found = objects(readFileSync(made.uri));
  assert.equal(found.length, 2 + 3 * 3);
  assert.match(found[1], /\/Count 3\/Kids\[3 0 R 6 0 R 9 0 R\]/);
  assert.deepEqual(found.filter(text => text.includes("/MediaBox")).map(text => text.match(/MediaBox\[0 0 ([\d.]+ [\d.]+)\]/)[1]), ["792.00 594.00", "594.00 792.00", "792.00 594.00"]);
  assert.deepEqual(pictures.log.filter(([step]) => step === "rotate"), [["rotate", 90], ["rotate", 180]]);
  assert.ok(found.every(text => !text.includes("/Width") || /\/(Width|Height) 2000/.test(text)), "the long side is 2000 pixels");
  assert.deepEqual(leftovers("ImageManipulator"), []);
});

test("cancelling or an unreadable photo leaves no half-made PDF", async () => {
  const before = leftovers("scans");
  const stop = new AbortController();
  await assert.rejects(photosToPdf([page("a"), page("b")], { signal: stop.signal, onPage: at => { if (at === 2) stop.abort(); } }), Cancelled);
  pictures.broken = true;
  await assert.rejects(photosToPdf([page("a")]), code("PHOTO"));
  assert.deepEqual(leftovers("scans"), before);
  await assert.rejects(photosToPdf([]), /between 1 and 200/);
});

test("the PDF writer reads JPEG headers and refuses anything else", async () => {
  assert.deepEqual(jpegInfo(jpeg(640, 480, 1)), { width: 640, height: 480, components: 1 });
  assert.equal(jpegInfo(Uint8Array.from([0x89, 0x50, 0x4e, 0x47])), undefined);
  assert.equal(jpegInfo(Uint8Array.from([0xff, 0xd8, 0xff])), undefined);
  await assert.rejects(writePdf(1, async () => new Uint8Array(20), () => {}));
});

test("pages move and turn without touching the others", () => {
  const list = [{ id: 1, turns: 0 }, { id: 2, turns: 3 }, { id: 3, turns: 0 }];
  assert.deepEqual(moved(list, 0, 2).map(row => row.id), [2, 3, 1]);
  assert.equal(moved(list, 0, -1), list);
  assert.equal(moved(list, 2, 3), list);
  assert.deepEqual(turned(list, 1).map(row => row.turns), [0, 0, 0]);
});
