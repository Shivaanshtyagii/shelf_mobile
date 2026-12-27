import assert from "node:assert/strict";
import test from "node:test";
import { load } from "./app.mjs";

const draft = await load("features/listings/draft.ts");
const campus = await load("features/campus/query.ts");
const pickup = await load("features/pickup/data.ts");
const profile = await load("features/account/profile-form.ts");
const messages = await load("features/messages/entries.ts");
const { scanDelay } = await load("features/listings/data.ts");
const { routeId } = await load("lib/route-id.ts");

test("prices are read digit by digit, in paise", () => {
  const read = price => draft.priceMinor({ ...draft.draftFrom(), selling: true, price });
  assert.equal(read("1.15"), 115);
  assert.equal(read("1,499"), 149900);
  assert.equal(read("0.5"), 50);
  for (const bad of ["", "1.234", "-5", "abc", "1e3"]) assert.ok(Number.isNaN(read(bad)), bad);
  assert.equal(draft.priceMinor({ ...draft.draftFrom(), price: "20" }), 0);
});

test("a draft names the first thing to fix", () => {
  const notes = { ...draft.draftFrom(), title: "T", description: "D", materialType: "NOTES", examName: "JEE Main", subject: "Physics", topics: ["Waves"] };
  const check = (changes, options = { publish: true, attached: true }) => draft.draftProblem({ ...notes, ...changes }, options);
  assert.equal(check({}), undefined);
  assert.match(check({ title: " " }), /title/);
  assert.match(check({ materialType: "MID_SEM" }), /material type/);
  assert.match(check({ topics: [] }), /topic/);
  assert.match(check({ selling: true, price: "0" }), /price/);
  assert.match(check({ selling: true, price: "100001" }), /price/);
  assert.match(check({}, { publish: true, attached: false }), /PDF/);
  assert.equal(check({}, { publish: false, attached: false }), undefined);
  assert.match(check({ scope: "CAMPUS_MARKETPLACE" }), /pickup/);
  assert.match(check({ scope: "CAMPUS_MATERIALS", branch: "CSE", semester: "x" }), /semester/);
});

test("a request leaves out the fields of other kinds of listing", () => {
  const item = { ...draft.draftFrom(), scope: "CAMPUS_MARKETPLACE", title: " Lamp ", description: "D", subject: "Physics", topics: ["Waves"], materialType: "NOTES", pickupLocation: "Gate" };
  const body = draft.draftRequest(item, { original: { revision: 3, pickupLocation: "Old gate", pickupPlaceId: "place" }, assetId: null, publish: false });
  assert.equal(body.title, "Lamp");
  assert.equal(body.revision, 3);
  assert.deepEqual([body.materialType, body.topics, body.examName, body.pickupPlaceId], [null, null, null, null]);
});

test("topics are added once, in the catalogue's spelling", () => {
  assert.deepEqual(draft.addTopic([], "waves", ["Waves"]), ["Waves"]);
  assert.deepEqual(draft.addTopic(["Waves"], " WAVES ", ["Waves"]), ["Waves"]);
  assert.equal(draft.addTopic(Array.from({ length: 10 }, (_, i) => "t" + i), "more", []).length, 10);
});

test("campus requests carry only their own scope's filters", () => {
  const materials = { ...campus.emptyCampus("CAMPUS_MATERIALS"), branch: "CSE", saleType: "GIVEAWAY", college: "all" };
  const sent = new URLSearchParams(campus.campusParams(materials, 2));
  assert.equal(sent.get("allColleges"), "true");
  assert.equal(sent.get("branch"), "CSE");
  assert.equal(sent.has("saleType"), false);
  assert.equal(sent.has("collegeId"), false);
  assert.equal(campus.campusFilterCount(materials), 2);
  assert.equal(campus.withCampusFilter(materials, "college", "col1").branch, "");
});

test("pickup actions follow the role and the status", () => {
  const row = status => ({ status, sellerId: "s" });
  assert.deepEqual(pickup.pickupActions(row("REQUESTED"), "s"), ["ACCEPTED", "DECLINED", "CANCELLED"]);
  assert.deepEqual(pickup.pickupActions(row("REQUESTED"), "b"), ["CANCELLED"]);
  assert.deepEqual(pickup.pickupActions(row("ACCEPTED"), "b"), ["CANCELLED"]);
  assert.deepEqual(pickup.pickupActions(row("COLLECTED"), "s"), []);
});

test("a meeting time has to be real and in the future", () => {
  const now = new Date(2026, 11, 27, 12).getTime();
  assert.equal(pickup.meetingTime("31/12/2026", "16:30", now), new Date(2026, 11, 31, 16, 30).toISOString());
  for (const [date, time] of [["31/02/2027", "10:00"], ["27/12/2026", "11:59"], ["1/1/2027", "24:00"], ["1/1/2027", "10:75"], ["soon", "10:00"]]) {
    assert.equal(pickup.meetingTime(date, time, now), undefined, date + " " + time);
  }
});

test("profile fields are checked and blanks are sent as null", () => {
  const form = profile.profileForm({ fullName: "Riya", semester: 3, profileVersion: 4, contactEmail: null, mobileNumber: null, about: null, collegeName: null, collegeCode: null, course: null, specialisation: null, studyYear: null, graduationYear: null });
  assert.equal(profile.profileProblem(form), undefined);
  assert.match(profile.profileProblem({ ...form, mobileNumber: "98765" }), /mobile/);
  assert.match(profile.profileProblem({ ...form, graduationYear: "26" }), /graduation/);
  const body = profile.profileRequest({ ...form, mobileNumber: "+91 98765 43210" }, 4);
  assert.deepEqual([body.mobileNumber, body.about, body.semester, body.profileVersion], ["+919876543210", null, 3, 4]);
});

test("a fresher copy of a message wins and order stays newest first", () => {
  const merged = messages.mergeEntries([{ id: 3, delivered: true }], [{ id: 3, delivered: false }, { id: 1 }, { id: 2 }], entry => entry.id);
  assert.deepEqual(merged.map(entry => entry.id), [3, 2, 1]);
  assert.equal(merged[0].delivered, true);
  assert.equal(messages.receipt({ outgoing: true, delivered: true, unread: false }), "Read");
  assert.equal(messages.receipt({ outgoing: false }), undefined);
});

test("scan polling slows down and then stops", () => {
  assert.equal(scanDelay(false, 0), false);
  assert.equal(scanDelay(true, 0), 4000);
  assert.equal(scanDelay(true, 40_000), 20_000);
  assert.equal(scanDelay(true, 170_000), 30_000);
  assert.equal(scanDelay(true, 180_000), false);
});

test("ids from links can't reach another address", () => {
  assert.equal(routeId("9b2c-11_a"), "9b2c-11_a");
  for (const bad of ["../account", "a/b", "a?x=1", "%2e%2e", "", ["a", "b"], undefined, "a".repeat(101)]) assert.equal(routeId(bad), undefined);
});
