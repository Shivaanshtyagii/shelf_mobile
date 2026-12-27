import assert from "node:assert/strict";
import test from "node:test";
import { compact, count, fileSize, price, relative } from "./format.ts";

test("formats prices, counts and sizes", () => {
  assert.equal(price(0), "Free");
  assert.equal(price(4900), "₹49");
  assert.equal(price(12345678), "₹1,23,456.78");
  assert.deepEqual([999, 1000, 1240, 999_949, 999_950].map(compact), ["999", "1k", "1.2k", "999.9k", "1M"]);
  assert.equal(count(1, "review"), "1 review");
  assert.equal(count(0, "review"), "0 reviews");
  assert.deepEqual([400, 53_000, 2_400_000].map(fileSize), ["1 KB", "53 KB", "2.4 MB"]);
});

test("shows short relative times and never the future", () => {
  const now = Date.parse("2026-12-27T12:00:00Z");
  assert.equal(relative("2026-12-27T11:59:30Z", now), "Just now");
  assert.equal(relative("2026-12-27T09:00:00Z", now), "3h");
  assert.equal(relative("2026-12-01T12:00:00Z", now), "3w");
  assert.equal(relative("2027-01-01T00:00:00Z", now), "Just now");
});
