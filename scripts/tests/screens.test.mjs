// What screens show, without drawing them: profiles, authors, campus and Saved lists, reported items and username links.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test, { after } from "node:test";
import { InfiniteQueryObserver } from "@tanstack/react-query";
import { holdAnswers, load, startApp } from "./app.mjs";

const { mock, session, api, ApiError } = await startApp();
const { queryClient: client } = await load("lib/query-client.ts");
after(() => { client.clear(); return mock.close(); });
const as = async email => { if (session.currentSession()) await session.signOut(); await session.signIn(email, "shelfhub"); };
const until = async done => { for (let tries = 0; !done(); tries++) { assert.ok(tries < 200, "took too long"); await new Promise(resolve => setTimeout(resolve, 5)); } };
/** Follows a list as a screen does. */
function watch(options) {
  const observer = new InfiniteQueryObserver(client, { ...options, retry: false });
  const stop = observer.subscribe(() => {});
  return { observer, stop, now: () => observer.getCurrentResult(), show: next => observer.setOptions({ ...next, retry: false }) };
}

test("a profile's notes are searched, filtered and sorted without changing the server's order for ties", async () => {
  const { findNotes, subjectsOf } = await load("features/members/notes.ts");
  const note = (id, title, subject, rating, saves) => ({ id, title, subject, rating, saves, price_minor: 0 });
  const notes = [note("a", "Waves", "Physics", null, 2), note("b", "Optics", "Physics", 4.5, undefined), note("c", "Cells", "Biology", 4.5, 9), note("d", "Heat WAVES", "Chemistry", 3, 2)];
  const find = (changes = {}) => findNotes(notes, { search: "", subject: "", sort: "recent", ...changes }).map(row => row.id).join("");
  assert.equal(find(), "abcd");
  assert.equal(find({ search: "  wAvEs " }), "ad");
  assert.equal(find({ search: "physics" }), "ab");
  assert.equal(find({ subject: "Physics", search: "opt" }), "b");
  assert.equal(find({ sort: "saved" }), "cadb");
  assert.equal(find({ sort: "rated" }), "bcda", "a tie keeps its order and no rating comes last");
  assert.equal(find({ search: "nothing" }), "");
  assert.deepEqual(subjectsOf(notes), ["Physics", "Biology", "Chemistry"]);
  assert.equal(notes.map(row => row.id).join(""), "abcd", "the cached list isn't reordered");
});

test("a note's row says its price, pages, year and rating, and leaves out what an older API doesn't send", async () => {
  const { noteFacts } = await load("features/members/notes.ts");
  const row = { id: "a", title: "Waves", subject: "Physics", rating: 4, price_minor: 14900 };
  assert.equal(noteFacts({ ...row, pages: 12, published_at: "2025-06-01T00:00:00Z" }), "Physics, ₹149, 12 pages, 2025, 4.0 stars");
  assert.equal(noteFacts({ ...row, rating: null }), "Physics, ₹149, not rated yet");
});

test("the mock's profile has more than one batch of notes, and only others can be messaged", async () => {
  await as("riya@example.com");
  const { batch } = await load("features/members/notes.ts");
  const other = await api("/members/arjun_v"), own = await api("/members/m0");
  assert.ok(other.notes.length > batch);
  assert.deepEqual([other.canMessage, own.canMessage], [true, false]);
  await session.signOut();
  assert.equal((await api("/members/m1")).canMessage, false);
});

test("an author's email check, history and rating are named for what they are", async () => {
  const { authorFacts } = await load("features/discovery/author-facts.ts");
  const author = { display_name: "Arjun", verified: true, uploads: 1, followers: 1200, following: false, saved: false };
  assert.deepEqual(authorFacts({ ...author, created_at: "2024-06-05T00:00:00Z", downloads: 4100, rating: 4.1, rating_count: 90 }),
    ["1 note, 1.2k followers", "Email verified, joined 2024", "4.1 stars from 90 ratings across all their notes, 4.1k downloads"]);
  assert.deepEqual(authorFacts(author), ["1 note, 1.2k followers", "Email verified"], "an older API");
  assert.deepEqual(authorFacts({ ...author, verified: false, rating: null, rating_count: 0, downloads: 0 }), ["1 note, 1.2k followers", "0 downloads"]);
});

test("one college's rows are never shown under another's name", async () => {
  await session.signOut();
  client.clear();
  const { campusFeed } = await load("features/campus/data.ts");
  const { campusLabel, emptyCampus } = await load("features/campus/query.ts");
  const at = (college, changes) => ({ ...emptyCampus("CAMPUS_MATERIALS"), college, ...changes });
  const rows = result => result.data?.pages.flatMap(page => page.items).length;
  const list = watch(campusFeed(client, at("col1")));
  await until(() => rows(list.now()) === 2);
  const colleges = list.now().data.pages[0].filters.colleges;

  // Within a college the old rows stay while a filter is applied.
  const slowBranch = holdAnswers("branch=");
  list.show(campusFeed(client, at("col1", { branch: "Computer Science" })));
  assert.deepEqual([rows(list.now()), list.now().isPlaceholderData], [2, true]);
  slowBranch();
  await until(() => rows(list.now()) === 1);

  const slow = holdAnswers("collegeId=col2");
  list.show(campusFeed(client, at("col2")));
  assert.deepEqual([list.now().data, list.now().isPending], [undefined, true]);
  assert.equal(campusLabel(at("col2"), undefined, colleges), "Sample College of Science");
  list.show(campusFeed(client, at("all")));
  assert.equal(list.now().data, undefined);
  await until(() => rows(list.now()) === 2);
  slow();
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(rows(list.now()), 2, "the slow answer for another college stays out");

  mock.faults.failing = "collegeId=col2";
  client.removeQueries({ queryKey: ["campus", at("col2")] });
  list.show(campusFeed(client, at("col2")));
  await until(() => list.now().isLoadingError);
  assert.equal(list.now().data, undefined);
  mock.faults.failing = "";
  await list.observer.refetch();
  assert.equal(rows(list.now()), 0);
  list.show(campusFeed(client, emptyCampus("CAMPUS_MARKETPLACE")));
  assert.equal(list.now().data, undefined);
  list.stop();
});

test("the college label names the selection, or waits for the member's own college", async () => {
  const { campusLabel, emptyCampus } = await load("features/campus/query.ts");
  const own = emptyCampus("CAMPUS_MATERIALS"), colleges = [{ id: "a", name: "College A" }, { id: "b", name: "College B" }];
  assert.equal(campusLabel(own, undefined, colleges), undefined);
  assert.equal(campusLabel(own, { colleges, selectedCollegeId: "b" }, colleges), "College B");
  assert.equal(campusLabel(own, { colleges, selectedCollegeId: null }, colleges), "All colleges");
  assert.equal(campusLabel({ ...own, college: "all" }, undefined, colleges), "All colleges");
  assert.equal(campusLabel({ ...own, college: "gone" }, undefined, colleges), undefined);
  assert.equal(campusLabel(emptyCampus("CAMPUS_MARKETPLACE"), undefined, colleges), undefined);
});

test("a failed second page of Saved keeps the first, can be asked for again, and repeats nothing", async () => {
  await as("riya@example.com");
  client.clear();
  const { savedFeed, savedRows } = await load("features/library/saved-notes.ts");
  const saved = mock.people.get("m0").saved;
  saved.clear();
  for (const row of mock.listings.filter(row => row.scope !== "CAMPUS_MARKETPLACE" && row.status === "APPROVED")) saved.add(row.id);
  const total = saved.size;
  assert.ok(total > 51);
  const list = watch(savedFeed);
  await until(() => list.now().isSuccess);
  assert.deepEqual([savedRows(list.now().data).length, list.now().hasNextPage], [50, true]);

  mock.faults.failing = "offset=50";
  await list.observer.fetchNextPage();
  assert.deepEqual([list.now().isFetchNextPageError, savedRows(list.now().data).length], [true, 50]);
  mock.faults.failing = "";
  // Something saved on the website meanwhile moves every row down by one, so the next page repeats one.
  const [first, ...rest] = saved;
  saved.clear();
  for (const id of ["n-new", first, ...rest]) saved.add(id);
  mock.listings.push({ ...mock.listings[0], id: "n-new" });
  await list.observer.fetchNextPage();
  const ids = savedRows(list.now().data).map(row => row.id);
  assert.deepEqual([list.now().isFetchNextPageError, list.now().hasNextPage, ids.length, new Set(ids).size], [false, false, total, total]);
  list.stop();
  await session.signOut();
  assert.equal(client.getQueryData(["saved-notes"]), undefined);
  await assert.rejects(api("/saved-notes?offset=50"), error => error instanceof ApiError && error.status === 401);
});

test("a reported item shows every photo only when the server says how many there are", async () => {
  const { reportedPhotos } = await load("features/moderation/data.ts");
  const report = { id: "q", listingId: "i1", reason: "The third photo is stolen", status: "PENDING", response: null, listingScope: "CAMPUS_MARKETPLACE" };
  const unknown = reportedPhotos(report, 1);
  assert.deepEqual([unknown.photos.length, unknown.complete], [1, false]);
  assert.match(unknown.photos[0].uri, /\/published\/i1\/file\?photo=0$/);
  assert.notEqual(reportedPhotos(report, 2).photos[0].key, unknown.photos[0].key, "without a version, an old picture isn't reused");
  const known = reportedPhotos({ ...report, listingExtraPhotoCount: 2, listingPublishedAt: "2026-12-01T00:00:00Z" }, 1);
  assert.deepEqual([known.photos.map(photo => photo.uri.at(-1)).join(""), known.complete], ["012", true]);
  assert.notEqual(known.photos[2].key, reportedPhotos({ ...report, listingExtraPhotoCount: 2, listingPublishedAt: "2026-12-02T00:00:00Z" }, 1).photos[2].key);
  const single = reportedPhotos({ ...report, listingExtraPhotoCount: 0 }, 1);
  assert.deepEqual([single.photos.length, single.complete], [1, true]);
});

test("a removed item's picture is gone, and today's report says nothing about its photos", async () => {
  const { reportedPhotos } = await load("features/moderation/data.ts");
  await as("mod@example.com");
  mock.listings.find(row => row.id === "i2").status = "ARCHIVED";
  assert.equal((await fetch(reportedPhotos({ listingId: "i2" }, 1).photos[0].uri)).status, 404);
  for (const report of (await api("/moderation/queue")).reports) assert.equal("listingExtraPhotoCount" in report, false);
  await as("riya@example.com");
  await assert.rejects(api("/moderation/queue"), error => error.status === 403);
});

test("username links follow the website's rules", async () => {
  const { usernameOf } = await load("lib/route-id.ts");
  assert.equal(usernameOf("Arjun_V"), "arjun_v");
  for (const bad of ["", "a-b", "a.b", "../you", "a/b", "a b", "é", "a".repeat(65), ["a"], undefined]) assert.equal(usernameOf(bad), undefined, String(bad));
  await as("riya@example.com");
  assert.equal((await api("/members/" + usernameOf("ARJUN_V"))).id, "m1");
  await assert.rejects(api("/members/" + usernameOf("nobody_here")), error => error.status === 404);
  await session.signOut();
  assert.equal((await api("/members/arjun_v")).id, "m1", "guests too");
});

test("a username link passes the native entry untouched, and the build announces it", async () => {
  const { commentRoute } = await load("lib/links.ts");
  const { resetRoute } = await load("lib/reset-link.ts");
  const { returnRoute } = await load("lib/google.ts");
  for (const link of ["https://shelfhub.in/u/arjun_v", "shelfhub://u/arjun_v", "/u/arjun_v"]) {
    for (const initial of [true, false]) assert.equal(commentRoute(resetRoute(returnRoute(link, initial))), link);
  }
  const { expo } = JSON.parse(readFileSync(new URL("../../app.json", import.meta.url)));
  const paths = expo.android.intentFilters.flatMap(filter => filter.data.map(entry => entry.pathPrefix));
  assert.deepEqual(paths, ["/notes/", "/members/", "/u/"]);
});

test("only handles the server confirmed lead to a profile", async () => {
  const { mentionPieces } = await load("features/discovery/comments/thread.ts");
  const pieces = mentionPieces("Thanks @Meher and @nobody", ["meher"]);
  assert.deepEqual(pieces.filter(piece => piece.mention).map(piece => piece.text), ["@Meher"]);
});
