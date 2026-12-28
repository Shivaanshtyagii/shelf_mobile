// Following and bookmarking: every screen that shows a member or a note has to agree, also after a failure.
import assert from "node:assert/strict";
import test, { after, beforeEach } from "node:test";
import { MutationObserver } from "@tanstack/react-query";
import { toasts } from "../test-native.mjs";
import { holdAnswers, load, startApp } from "./app.mjs";

const { mock, session } = await startApp();
const { loadNote } = await load("features/discovery/data.ts");
const { loadMember } = await load("features/members/data.ts");
const { followOptions } = await load("features/members/follow.ts");
const { bookmarkOptions } = await load("features/library/bookmark.ts");
const { queryClient: client } = await load("lib/query-client.ts");
after(() => { client.clear(); return mock.close(); });

const open = {
  member: id => client.fetchQuery({ queryKey: ["members", id], staleTime: 0, retry: false, queryFn: ({ signal }) => loadMember(client, id, signal) }),
  note: id => client.fetchQuery({ queryKey: ["note", id], staleTime: 0, retry: false, queryFn: ({ signal }) => loadNote(client, id, signal) }),
};
const member = id => { const { following, followers } = client.getQueryData(["members", id]); return [following, followers]; };
const author = id => { const { following, followers } = client.getQueryData(["note", id]).author; return [following, followers]; };
const everywhere = () => [member("m1"), member("arjun_v"), author("n0"), author("n1")];
const follow = on => new MutationObserver(client, followOptions(client)).mutate({ id: "m1", on });
const bookmark = (id, on) => new MutationObserver(client, bookmarkOptions(client)).mutate({ id, on });
const saved = id => { const row = client.getQueryData(["members", "m1"]).notes.find(note => note.id === id); return [client.getQueryData(["note", id]).author.saved, row.saved, row.saves]; };
const settle = () => new Promise(resolve => setImmediate(resolve));

beforeEach(async () => {
  mock.faults.failing = "";
  client.clear();
  toasts.length = 0;
  mock.people.get("m0").following.clear();
  mock.people.get("m0").saved.clear();
  if (!session.currentSession()) await session.signIn("riya@example.com", "shelfhub");
  await Promise.all([open.member("m1"), open.member("arjun_v"), open.note("n0"), open.note("n1"), open.note("n5")]);
});

test("following by id reaches the profile under both names and every note by that member, once", async () => {
  const [[, followers], , [, noteFollowers]] = everywhere();
  const note = client.getQueryData(["note", "n0"]), other = client.getQueryData(["note", "n5"]);
  const running = follow(true);
  await settle();
  const followed = [[true, followers + 1], [true, followers + 1], [true, noteFollowers + 1], [true, noteFollowers + 1]];
  assert.deepEqual(everywhere(), followed, "at once");
  await running;
  assert.deepEqual(everywhere(), followed, "and still after the answer");
  assert.ok(mock.people.get("m0").following.has("m1"));
  assert.deepEqual({ ...client.getQueryData(["note", "n0"]), author: null }, { ...note, author: null }, "nothing else changes");
  assert.equal(client.getQueryData(["note", "n5"]), other, "a note by someone else is left alone");
  await follow(false);
  assert.deepEqual(everywhere(), [[false, followers], [false, followers], [false, noteFollowers], [false, noteFollowers]]);
  await Promise.all([open.member("m1"), open.member("arjun_v"), open.note("n0"), open.note("n1")]);
  assert.deepEqual(everywhere(), [[false, followers], [false, followers], [false, noteFollowers], [false, noteFollowers]], "the server counts the same");
});

test("a failed follow goes back everywhere and says so", async () => {
  const before = everywhere();
  mock.faults.failing = "/follow";
  await assert.rejects(follow(true));
  assert.deepEqual(everywhere(), before);
  assert.equal(toasts.length, 1);
});

test("rapid taps end where the server is, whichever of them fail", async () => {
  const before = everywhere();
  await Promise.all([follow(true), follow(false), follow(true)]);
  assert.deepEqual(member("m1"), [true, before[0][1] + 1]);
  mock.faults.failing = "enabled=false";
  await Promise.allSettled([follow(false), follow(true)]);
  assert.deepEqual([member("m1")[0], mock.people.get("m0").following.has("m1")], [true, true]);
  await follow(true);
  mock.faults.failing = "/follow";
  await Promise.allSettled([follow(false), follow(true)]);
  assert.deepEqual(everywhere().map(([following]) => following), [true, true, true, true], "both failed, so nothing changed");
  assert.equal(member("m1")[1], before[0][1] + 1);
});

test("a page that was loading during the tap doesn't undo it", async () => {
  const release = holdAnswers("/members/arjun_v");
  const loading = open.member("arjun_v");
  await new Promise(resolve => setTimeout(resolve, 30));
  await follow(true);
  release();
  await loading;
  assert.deepEqual(member("arjun_v"), member("m1"));
  assert.equal(member("m1")[0], true);
});

test("a late answer never reaches the next account", async () => {
  mock.faults.failing = "/follow";
  const release = holdAnswers("/follow");
  const late = assert.rejects(follow(true));
  await new Promise(resolve => setTimeout(resolve, 30));
  await session.signOut();
  mock.faults.failing = "";
  await session.signIn("mod@example.com", "shelfhub");
  await open.member("m1");
  const before = member("m1");
  release();
  await late;
  await settle();
  assert.deepEqual(member("m1"), before);
  assert.deepEqual(toasts, []);
  await session.signOut();
});

test("guests and the member themselves can't follow, and nothing stays changed", async () => {
  await session.signOut();
  await open.member("m1");
  const before = member("m1");
  await assert.rejects(follow(true), error => error.status === 401);
  assert.deepEqual(member("m1"), before);
  await session.signIn("arjun@example.com", "shelfhub");
  await open.member("m1");
  assert.equal(client.getQueryData(["members", "m1"]).canMessage, false);
  await assert.rejects(follow(true), error => error.status === 400);
  assert.equal(member("m1")[0], false);
  await session.signOut();
});

test("a bookmark agrees on the note, the author's profile and Saved, and goes back when refused", async () => {
  client.setQueryData(["saved-notes"], { pages: [[]], pageParams: [0] });
  const saves = saved("n0")[2];
  await bookmark("n0", true);
  assert.deepEqual(saved("n0"), [true, true, saves + 1]);
  assert.deepEqual(saved("n1"), [false, false, saves]);
  assert.equal(client.getQueryState(["saved-notes"]).isInvalidated, true, "Saved is asked for again");
  await bookmark("n0", false);
  assert.deepEqual(saved("n0"), [false, false, saves]);
  mock.faults.failing = "/bookmark";
  await assert.rejects(bookmark("n0", true));
  assert.deepEqual(saved("n0"), [false, false, saves]);
  assert.equal(toasts.length, 1);
});
