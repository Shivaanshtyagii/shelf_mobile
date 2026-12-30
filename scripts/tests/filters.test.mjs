// The filters every list shares, and the Saved list, which filters what is already on the phone.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test, { after } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { load, startApp } from "./app.mjs";

const { mock, session, api } = await startApp();
const { exploreGroups } = await load("features/discovery/filters.ts");
const { emptyQuery } = await load("features/discovery/query.ts");
const { campusGroups } = await load("features/campus/filters.ts");
const { emptyCampus } = await load("features/campus/query.ts");
const { allSaved, findSaved, savedDetails, savedFacts } = await load("features/library/saved-notes.ts");
after(() => mock.close());

const find = (groups, title) => groups.find(group => group.title === title);

test("a new exam clears its subject and offers that exam's own subjects", () => {
  const applied = { ...emptyQuery, exam: "JEE Main", subject: "Physics" };
  const published = { exams: ["JEE Main", "NEET UG"], subjects: ["Physics"], topics: ["Optics"] };
  assert.deepEqual(find(exploreGroups(applied, applied, published), "Topic").options, ["Optics"]);
  const next = find(exploreGroups(applied, applied, published), "Exam").pick("NEET UG");
  assert.deepEqual([next.exam, next.subject], ["NEET UG", ""]);
  assert.deepEqual(find(exploreGroups(next, applied, published), "Topic").options, []);
});

test("campus asks about colleges or about items, never both", () => {
  const context = { filters: { branches: ["CSE"], semesters: [3], colleges: [], selectedCollegeId: null }, colleges: [{ id: "c1", name: "One" }], catalog: [{ code: "x", category: "Books", subcategory: "Novels", item: "Novel" }] };
  const materials = emptyCampus("CAMPUS_MATERIALS"), market = emptyCampus("CAMPUS_MARKETPLACE");
  assert.deepEqual(campusGroups(materials, materials, context).map(group => group.pill), ["Sort by", "College", "Branch", "Semester", "Kind"]);
  const other = { ...materials, college: "c1" };
  assert.deepEqual(find(campusGroups(other, materials, context), "Branch").options, [], "branches of the old college are not offered for a new one");
  const books = find(campusGroups(market, market, context), "Category").pick("Books");
  assert.deepEqual(find(campusGroups(books, market, context), "Type").options, ["Novels"]);
});

test("saved notes are searched, narrowed and ordered on the phone", () => {
  const notes = [
    { id: "a", title: "Wave Optics", scope: "EXPLORE", published_at: "2026-01-01T00:00:00Z" },
    { id: "b", title: "Data structures", scope: "CAMPUS_MATERIALS", published_at: "2026-03-01T00:00:00Z" },
    { id: "c", title: "Optics revision" },
  ];
  const ids = changes => findSaved(notes, { ...allSaved, ...changes }).map(note => note.id).join("");
  assert.equal(ids({}), "abc");
  assert.equal(ids({ q: "optics" }), "ac");
  assert.equal(ids({ place: "CAMPUS_MATERIALS" }), "b");
  assert.equal(ids({ order: "PUBLISHED" }), "bac");
  assert.equal(ids({ order: "TITLE" }), "bca");
  assert.equal(notes.map(note => note.id).join(""), "abc", "the cached list keeps its order");
});

test("details for a saved note never count as a view", async () => {
  await session.signIn("riya@example.com", "shelfhub");
  const client = new QueryClient(), before = mock.seen.views;
  const [{ id }] = (await api("/explore?page=0&size=20")).items;
  const facts = savedFacts(await client.fetchQuery(savedDetails(client, id)));
  assert.ok(facts.author && facts.topic);
  assert.equal(mock.seen.views, before);
  assert.equal(client.getQueryData(["note", id]), undefined, "opening it later still counts");
  client.clear(); // Its hour-long cache timer would keep the test process open.
});

test("the back swipe reaches the app on Android 13 to 15", () => {
  // React Native 0.88 registers its own back callback only on Android 16. With this on, older versions close the app instead.
  assert.equal(JSON.parse(readFileSync("app.json", "utf8")).expo.android.predictiveBackGestureEnabled, false);
});
