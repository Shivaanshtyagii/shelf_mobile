// Reports, moderation, likes from a link, shared comments, password reset, private pictures, places and Study Buddy.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test, { after } from "node:test";
import { Paths, printer } from "../test-native.mjs";
import { load, pdfFile, startApp, startClassifier } from "./app.mjs";

const { mock, session, api, privateLink, ApiError } = await startApp();
const { checkOf, sendReport, statusLabel } = await load("features/moderation/data.ts");
const files = await load("lib/note-files.ts");
const links = await load("lib/links.ts");
const reset = await load("lib/reset-link.ts");
const places = await load("lib/places.ts");
const buddy = await load("features/buddy/preference.ts");
const { queryClient } = await load("lib/query-client.ts");
after(() => { queryClient.clear(); return mock.close(); });
await startClassifier();

const status = wanted => error => error instanceof ApiError && error.status === wanted;
const as = async email => { if (session.currentSession()) await session.signOut(); await session.signIn(email, "shelfhub"); };

test("a reported note reaches a moderator, and the reporter reads the answer", async () => {
  await assert.rejects(sendReport("n0", "Wrong answers"), status(401), "guests have to sign in");
  await as("riya@example.com");
  await sendReport("n0", "  Page 12 is wrong  ");
  await assert.rejects(sendReport("n0", "Again"), error => error.code === "ALREADY_REPORTED");
  await assert.rejects(sendReport("n1", " "), status(400));
  await assert.rejects(api("/moderation/queue"), status(403), "a member can't open the queue");

  await as("mod@example.com");
  assert.equal((await api("/auth/me")).role, "MODERATOR");
  const report = (await api("/moderation/queue")).reports.find(row => row.listingId === "n0");
  assert.deepEqual([report.reason, report.listingScope], ["Page 12 is wrong", "EXPLORE"]);
  await api("/moderation/reports/" + report.id, { method: "POST", body: { accepted: true, reason: "Fixed by the author." } });
  await assert.rejects(api("/moderation/reports/" + report.id, { method: "POST", body: { accepted: false, reason: "Late" } }), status(409));

  await as("riya@example.com");
  const [mine] = (await api("/moderation/mine")).reports;
  assert.deepEqual([mine.status, mine.response, mine.listingTitle], ["RESOLVED", "Fixed by the author.", mock.listings[0].title]);
});

test("a moderator reads, approves, refuses and takes down, and a member appeals", async () => {
  await as("mod@example.com");
  const queue = await api("/moderation/queue");
  const listing = queue.listings.find(row => row.id === "w1");
  assert.deepEqual(checkOf(queue, "w1").pages, [3, 1, 5, 8, 10], "flagged pages come first");
  assert.ok(readFileSync(await files.attachmentFile(listing)).subarray(0, 5).equals(Buffer.from("%PDF-")));
  await assert.rejects(api("/moderation/listings/w1", { method: "POST", body: { revision: 9, outcome: "APPROVED", reason: "ok" } }), status(409), "an edited listing has to be read again");
  await api("/moderation/listings/w1", { method: "POST", body: { revision: 1, outcome: "APPROVED", reason: "Good notes" } });
  assert.ok((await api("/explore?q=electrochemistry")).items.length);
  await api("/moderation/listings/i2/takedown", { method: "POST", body: { reason: "Not allowed here" } });

  await as("riya@example.com");
  await assert.rejects(files.attachmentFile({ id: "w2", revision: 1, scope: "CAMPUS_MARKETPLACE" }), status(404), "a member can't open someone else's pending photos");
  const removed = (await api("/listings/mine?drafts=true")).find(row => row.id === "i2");
  assert.equal(removed.status, "ARCHIVED");
  const [decision] = await api("/moderation/listings/i2/history");
  assert.equal(decision.reason, "Not allowed here");
  await api(`/moderation/decisions/${decision.id}/appeals`, { method: "POST", body: { reason: "It is only a coat" } });
  await assert.rejects(api(`/moderation/decisions/${decision.id}/appeals`, { method: "POST", body: { reason: "Again" } }), status(409));

  await as("mod@example.com");
  const [appeal] = (await api("/moderation/queue")).appeals;
  await api("/moderation/appeals/" + appeal.id, { method: "POST", body: { accepted: true, reason: "Fair" } });
  assert.deepEqual((await api("/moderation/queue")).appeals, []);
});

test("a moderator's look at a profile photo uses a signed link and never the member's token", async () => {
  const [photo] = await api("/moderation/photos");
  const link = await privateLink(`/moderation/photos/${photo.asset_id}/preview`);
  assert.equal((await fetch(link)).status, 200);
  await api("/moderation/photos/" + photo.asset_id, { method: "POST", body: { accepted: true, reason: "Fine" } });
  assert.equal(mock.people.get("m2").photo, photo.asset_id);
  assert.deepEqual(mock.seen.leaks, []);
});

test("broken check data never breaks the queue", () => {
  const check = extra => checkOf({ listings: [], reports: [], appeals: [], contentChecks: [{ listing_id: "x", moderation_status: "QUARANTINED", sampled_pages: "[1,2]", flagged_page_numbers: "nope", flag_reasons: "{}", ...extra }] }, "x");
  assert.deepEqual([check().flagged, check().reasons, check().pages, check().status], [[], [], [1, 2], "Quarantined"]);
  assert.equal(checkOf({ listings: [], reports: [], appeals: [] }, "x"), undefined);
  assert.equal(statusLabel("PENDING_REVIEW"), "Pending review");
});

test("a note opened from a link has its likes, for a guest and for a member", async () => {
  await session.signOut();
  const guest = (await api("/notes/n0")).activity;
  assert.deepEqual([typeof guest.likes, guest.liked], ["number", false]);
  await as("arjun@example.com");
  await api("/notes/n0/like?enabled=true", { method: "PUT" });
  assert.deepEqual((({ likes, liked }) => ({ likes, liked }))((await api("/notes/n0")).activity), { likes: guest.likes + 1, liked: true });
  await session.signOut();
  assert.equal((await api("/notes/n0")).activity.liked, false);
});

test("comment links are the website's, and open on the comment in the app", () => {
  assert.equal(links.noteLink("n0", "c2"), "http://localhost:3000/notes/n0#comment-c2");
  assert.equal(links.noteLink("n0"), "http://localhost:3000/notes/n0");
  for (const [link, route] of [
    ["https://shelfhub.in/notes/n0#comment-c2", "https://shelfhub.in/notes/n0?comment=c2"],
    ["shelfhub://notes/n0#comment-c2", "shelfhub://notes/n0?comment=c2"],
    ["/notes/n0?from=x#comment-c2", "/notes/n0?comment=c2"],
  ]) assert.equal(links.commentRoute(link), route);
  for (const link of ["https://shelfhub.in/notes/n0", "/notes/n0#comment-../../you", "/members/m1#comment-c2", "/notes/../x#comment-c2/.."]) assert.equal(links.commentRoute(link), link);
});

test("a password reset keeps its token out of routes, works once, and leads to the new password", async () => {
  await session.requestPasswordReset("arjun@example.com");
  await session.requestPasswordReset("nobody@example.com");
  const [[token]] = [...mock.resets];
  assert.equal(mock.resets.size, 1);
  assert.equal(reset.resetRoute("shelfhub://reset-password?token=" + token), "/reset-password");
  assert.equal(reset.takeResetToken(), token);
  assert.equal(reset.takeResetToken(), undefined, "it is handed over once");
  await assert.rejects(session.resetPassword(token, "short"), /longer password/);
  await session.resetPassword(token, "a-brand-new-password");
  await assert.rejects(session.resetPassword(token, "a-brand-new-password"), error => error.code === "INVALID_TOKEN" && /new one/.test(error.message));
  await assert.rejects(session.signIn("arjun@example.com", "shelfhub"), status(401));
  await session.signIn("arjun@example.com", "a-brand-new-password");
  mock.revoke("arjun@example.com");
  await session.signOut();
});

test("links that only look like a reset don't carry anything in", () => {
  for (const link of ["shelfhub://reset-password", "shelfhub://reset-password?token=abc", "shelfhub://reset-password?token=aaaaaaaa&token=bbbbbbbb", "shelfhub://reset-password?token=aaaaaaaa%2F..%2Fx"]) {
    assert.equal(reset.resetRoute(link), "/reset-password");
    assert.equal(reset.takeResetToken(), undefined, link);
  }
  for (const link of ["shelfhub://notes/reset-password?token=aaaaaaaaaa", "https://evil.test/reset-password?token=aaaaaaaaaa"]) assert.equal(reset.resetRoute(link), link);
});

test("college covers and faces are kept as private files, and go at sign-out", async () => {
  const cover = ["/campus/c1/preview?cover=true", "cover-c1-1"], face = ["/messages/people/m1/photo/photo-m1", "photo-photo-m1"];
  await assert.rejects(files.privateFile(...cover), status(401), "guests don't get them");
  await as("riya@example.com");
  const saved = [await files.privateFile(...cover), await files.privateFile(...face)];
  const requests = mock.seen.requests.length;
  assert.deepEqual([await files.privateFile(...cover), await files.privateFile(...face)], saved);
  assert.equal(mock.seen.requests.length, requests, "the second look costs nothing");
  await assert.rejects(files.privateFile("/messages/people/m1/photo/photo-m2", "other"), status(404));
  assert.equal((await api("/messages")).find(row => row.peer === "m1").photo_asset_id, "photo-m1");
  assert.equal((await api("/messages/m1"))[0].peer_photo_asset_id, "photo-m1");
  await session.signOut();
  assert.ok(saved.every(uri => !existsSync(uri)));
  assert.deepEqual(mock.seen.leaks, []);
});

test("pictures from one private file share a single download", async () => {
  await as("mod@example.com");
  const before = mock.seen.requests.length;
  const uris = await Promise.all(Array.from({ length: 5 }, () => files.attachmentFile({ id: "w2", revision: 1, scope: "CAMPUS_MARKETPLACE" }, 1)));
  assert.equal(new Set(uris).size, 1);
  assert.equal(mock.seen.requests.slice(before).filter(request => request.path.startsWith("/storage/")).length, 1);
  await assert.rejects(Promise.all([1, 2].map(() => files.attachmentFile({ id: "w2", revision: 1, scope: "CAMPUS_MARKETPLACE" }, 7))), status(404));
  await session.signOut();
});

test("published photos change address with the listing, and private ones need permission", async () => {
  const item = { id: "i1", extraPhotoCount: 2, publishedAt: "2026-12-01T00:00:00Z", title: "Scientific calculator" };
  const photos = files.publishedPhotos(item);
  assert.equal(photos.length, 3);
  assert.notEqual(photos[0].key, files.publishedPhotos({ ...item, publishedAt: "2026-12-02T00:00:00Z" })[0].key);
  assert.ok(existsSync(await files.downloadedPhoto(item, 2)));
  await assert.rejects(files.downloadedPhoto(item, 5));
  await assert.rejects(files.attachedPhotos({ id: "w2", revision: 1, scope: "CAMPUS_MARKETPLACE", extraPhotoCount: 1 })[1].load(), status(401));
});

test("drafts publish as they are, stale ones are refused, and closing an item keeps it out of the market", async () => {
  await as("riya@example.com");
  const { saveListing } = await load("features/listings/save.ts");
  const { draftFrom } = await load("features/listings/draft.ts");
  const draft = { ...draftFrom(), title: "Optics", description: "Short.", materialType: "NOTES", examName: "JEE Main", subject: "Physics", topics: ["Waves"] };
  const saved = await saveListing({ draft, files: [pdfFile()], publish: false }, new Map());
  await assert.rejects(api(`/listings/${saved.id}/publish`, { method: "POST", body: { revision: saved.revision + 1 } }), status(409));
  assert.equal((await api(`/listings/${saved.id}/publish`, { method: "POST", body: { revision: saved.revision } })).status, "PENDING");
  assert.ok((await files.printableFile({ ...saved, title: "Waves / optics" }, false).catch(() => "")) === "", "an unpublished note has no public file to print");
  await api(`/listings/${saved.id}/archive`, { method: "POST" });
  assert.equal((await api("/listings/mine?drafts=true")).find(row => row.id === saved.id).status, "ARCHIVED");
});

test("printing uses the note's name, and closing the print screen is not a fault", async () => {
  const { printPdf } = await load("lib/print-pdf.ts");
  const { note } = await api("/notes/n0");
  const uri = await files.printableFile(note, false);
  assert.match(uri, /Rotational motion solved from first principles\.pdf$/);
  assert.ok(uri.startsWith(Paths.cache.uri));
  let printed;
  printer.print = async options => { printed = options.uri; };
  await printPdf(uri);
  assert.equal(printed, uri);
  printer.print = async () => { throw new Error("Printing did not complete"); };
  await printPdf(uri);
  printer.print = async () => { throw new Error("No printer service"); };
  await assert.rejects(printPdf(uri), /isn’t available/);
});

test("pickups name the item's own place", async () => {
  const [pickup] = await api("/pickup");
  assert.equal(pickup.pickupLocation, "Hostel 4");
});

test("map addresses are encoded, use the free frames, and stay off without a key", async () => {
  const evil = "Gate \"><script>alert(1)</script> & co";
  assert.match(places.mapsLink("Library gate", "ChIJabc"), /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=Library\+gate&query_place_id=ChIJabc$/);
  assert.match(places.mapFrame("Library", "ChIJabc", "KEY"), /^https:\/\/www\.google\.com\/maps\/embed\/v1\/place\?key=KEY&q=place_id%3AChIJabc$/);
  assert.match(places.mapFrame("Library", "ChIJabc", undefined), /^https:\/\/maps\.google\.com\/maps\?q=Library&z=16&output=embed$/);
  const page = places.mapPage(places.mapFrame(evil));
  assert.doesNotMatch(page, /<script/);
  assert.equal(page.match(/<iframe/g).length, 1);
  assert.deepEqual(await places.findPlaces("Library", "session"), [], "nothing is sent to Google while suggestions are off");
  assert.match(places.newSearchSession(), /^[0-9a-f]{32}$/);
});

test("Study Buddy introduces itself to guests once, then remembers", () => {
  const { initialPreference, introDuration, modeAt } = buddy, now = 1_000_000;
  assert.equal(initialPreference(undefined, false, now), "Quiet");
  assert.equal(initialPreference(undefined, true, now), now + introDuration);
  assert.equal(initialPreference(String(now + 5000), true, now), now + 5000);
  for (const old of [String(now - 1), String(now + introDuration + 1), "nonsense"]) assert.equal(initialPreference(old, true, now), "Quiet");
  for (const mode of ["On", "Quiet", "Hide"]) assert.equal(initialPreference(mode, true, now), mode);
  assert.deepEqual([modeAt(now + 1, now), modeAt(now, now), modeAt("Hide", now)], ["On", "Quiet", "Hide"]);
});

test("Study Buddy's choice survives a restart", async () => {
  const first = await load("features/buddy/buddy.ts");
  assert.equal(typeof first.buddyPreference(), "number");
  assert.equal(first.buddyPreference(null), "Quiet");
  first.setBuddyMode("Hide", "m0");
  const again = await load("features/buddy/buddy.ts?again");
  assert.equal(again.buddyPreference("m0"), "Hide");
  assert.equal(again.buddyPreference("m1"), "Quiet");
});
