// Conversation history: nothing may go missing between two polls, however many messages arrive in between.
import assert from "node:assert/strict";
import test, { after, beforeEach } from "node:test";
import { holdAnswers, load, startApp } from "./app.mjs";

const { mock, session, api } =await startApp();
const { historyKey, loadHistory, loadOlder } = await load("features/messages/data.ts");
const { queryClient } = await load("lib/query-client.ts");
after(() => { queryClient.clear(); return mock.close(); });

const peer = "m1";
const send = (ids, from = peer, to = "m0") => { for (const id of ids) mock.messages.push({ id, from, to, body: "message " + id, sent_at: new Date().toISOString(), delivered: false, read: false }); };
const range = (first, last) => Array.from({ length: last - first + 1 }, (_, index) => first + index);
const poll = (who = peer) => queryClient.fetchQuery({ queryKey: historyKey(who), staleTime: 0, retry: false, queryFn: ({ signal }) => loadHistory(queryClient, who, signal) });
const cached = (who = peer) => queryClient.getQueryData(historyKey(who));
const ids = (who = peer) => cached(who).entries.map(entry => entry.id);
async function toTheStart(who = peer) {
  for (let page = 0; cached(who).more; page++) {
    assert.ok(page < 10, "paging has to end");
    await loadOlder(queryClient, who);
  }
}

beforeEach(async () => {
  queryClient.clear();
  mock.messages.length = 0;
  if (!session.currentSession()) await session.signIn("riya@example.com", "shelfhub");
});

for (const arrived of [0, 1, 49, 50, 51, 60, 130]) {
  test(`${arrived} new messages between polls: every one can be reached once, newest first`, async () => {
    send(range(1, 10));
    await poll();
    assert.deepEqual([ids().length, cached().more], [10, false]);
    send(range(11, 10 + arrived));
    await poll();
    await poll();
    await toTheStart();
    assert.deepEqual(ids(), range(1, 10 + arrived).reverse());
  });
}

test("gaps in the numbers are other people's messages, and pages already loaded stay through a poll", async () => {
  send(range(1, 120).map(id => id * 7));
  await poll();
  await loadOlder(queryClient, peer);
  assert.equal(ids().length, 100);
  send([900, 950]);
  await poll();
  assert.equal(ids().length, 102);
  await toTheStart();
  assert.equal(ids().length, 122);
});

test("an older page that arrives after the rows started again is dropped, and asking again works", async () => {
  send(range(1, 80));
  await poll();
  const release = holdAnswers("before=31");
  const late = loadOlder(queryClient, peer);
  send(range(81, 200));
  await poll();
  release();
  await late;
  assert.deepEqual(ids(), range(151, 200).reverse());
  await toTheStart();
  assert.deepEqual(ids(), range(1, 200).reverse());
});

test("answers in any order leave no gap", async () => {
  const { appendOlder } = await load("features/messages/entries.ts");
  const rows = (first, last) => range(first, last).reverse().map(id => ({ id }));
  const restarted = { entries: rows(151, 200), more: true };
  assert.equal(appendOlder(restarted, rows(1, 30), 31, entry => entry.id), restarted, "asked for before the restart");
  const once = appendOlder(restarted, rows(101, 150), 151, entry => entry.id);
  assert.equal(once.entries.length, 100);
  assert.equal(appendOlder(once, rows(101, 150), 151, entry => entry.id), once, "a second tap's copy of the same page");
});

test("a poll that was replaced can't bring its old answer back", async () => {
  send(range(1, 10));
  await poll();
  const old = queryClient.fetchQuery({ queryKey: historyKey(peer), staleTime: 0, retry: false, queryFn: async ({ signal }) => { const answer = await loadHistory(queryClient, peer, signal); await new Promise(resolve => setTimeout(resolve, 60)); return answer; } }).catch(() => {});
  await new Promise(resolve => setTimeout(resolve, 30));
  await queryClient.cancelQueries({ queryKey: historyKey(peer) });
  send(range(11, 12));
  await poll();
  await old;
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.deepEqual(ids(), range(1, 12).reverse());
});

test("a failed poll or page keeps the rows, and trying again finds the rest", async () => {
  send(range(1, 10));
  await poll();
  send(range(11, 80));
  mock.faults.html = 1;
  await assert.rejects(poll());
  assert.deepEqual(ids(), range(1, 10).reverse());
  await poll();
  mock.faults.html = 1;
  await assert.rejects(loadOlder(queryClient, peer));
  assert.deepEqual([ids().length, cached().more], [50, true]);
  await toTheStart();
  assert.deepEqual(ids(), range(1, 80).reverse());
});

test("nothing is marked read while an unread message is still to be loaded", async () => {
  const { hidesUnread, readThrough } = await load("features/messages/entries.ts");
  send(range(1, 10));
  await poll();
  await api(`/messages/${peer}/read?through=10`, { method: "POST" });
  send(range(11, 70));
  await poll();
  assert.deepEqual([hidesUnread(cached()), readThrough(cached())], [true, undefined], "11 to 20 are unread and out of sight");
  await loadOlder(queryClient, peer);
  assert.deepEqual([hidesUnread(cached()), readThrough(cached())], [false, 70]);
  assert.equal(readThrough({ entries: [{ id: 3, outgoing: true, unread: true }], more: true }), undefined);
  assert.equal(readThrough({ entries: [{ id: 3, unread: true }], more: false }), 3);
});

test("two conversations keep their own rows, and signing out drops both and any page on its way", async () => {
  send(range(1, 60));
  send(range(61, 65), "m2");
  await poll();
  await poll("m2");
  assert.deepEqual([ids().length, ids("m2").length], [50, 5]);
  const late = assert.rejects(loadOlder(queryClient, peer));
  await session.signOut();
  await late;
  assert.deepEqual([cached(), cached("m2")], [undefined, undefined]);
});

test("the inbox keeps one row per person in order, and loses nobody when many write at once", async () => {
  for (let index = 0; index < 130; index++) mock.people.set("p" + index, { ...mock.people.get("m2"), id: "p" + index, displayName: "Person " + index, photo: null });
  const everyone = first => range(0, 129).forEach(index => send([first + index], "p" + index));
  const inbox = () => queryClient.fetchQuery({ queryKey: historyKey(), staleTime: 0, retry: false, queryFn: ({ signal }) => loadHistory(queryClient, undefined, signal) });
  const seen = () => queryClient.getQueryData(historyKey());
  const all = async () => { for (let page = 0; seen().more && page < 10; page++) await loadOlder(queryClient); return seen().entries.map(entry => entry.peer); };
  everyone(1);
  await inbox();
  assert.equal((await all()).length, 130);
  send([500], "p3");
  await inbox();
  assert.deepEqual([seen().entries.length, seen().entries[0].peer], [130, "p3"], "someone moving up is still one row");
  everyone(1000);
  await inbox();
  const peers = await all();
  assert.deepEqual([peers.length, new Set(peers).size, peers[0]], [130, 130, "p129"]);
  assert.deepEqual(seen().entries.map(entry => entry.id), range(1000, 1129).reverse());
});
