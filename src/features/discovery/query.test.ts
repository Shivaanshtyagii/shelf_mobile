import assert from "node:assert/strict";
import test from "node:test";
import { appliedFilters, emptyQuery, exploreParams, isFiltered, withFilter } from "./query.ts";

test("sends only the parameters that are set", () => {
  assert.equal(exploreParams(emptyQuery, 0), "page=0&size=20&sort=RELEVANCE");
  assert.equal(exploreParams({ ...emptyQuery, q: "C & D", examGroup: "JEE" }, 2), "page=2&size=20&q=C+%26+D&examGroup=JEE&sort=RELEVANCE");
});

test("changing a parent filter clears the filters below it", () => {
  const query = { ...emptyQuery, exam: "JEE Main", subject: "Physics", topic: "Optics" };
  assert.deepEqual(appliedFilters(withFilter(query, "subject", "")).map(f => f.key), ["exam"]);
  assert.equal(isFiltered(withFilter(query, "exam", "")), false);
  assert.equal(withFilter(query, "topic", "Mechanics").subject, "Physics");
});
