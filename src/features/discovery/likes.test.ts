import assert from "node:assert/strict";
import test from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { hasLikes, likeKey, patchLikes, setLiked, watchLikes, withLikes, type LikeChange, type Likes } from "./likes.ts";

type Note = { activity: Partial<Likes> & { views: number } };
type Feed = { pages: { items: { id: string; metrics: Likes }[] }[] };

function setup(activity: Note["activity"] = { views: 3, likes: 4, liked: false }) {
  const client = new QueryClient();
  const card = (id: string) => ({ id, metrics: { likes: 4, liked: false } });
  client.setQueryData(["explore", { q: "" }], { pages: [{ items: [card("a"), card("b")] }] }, { updatedAt: 1000 });
  client.setQueryData(["explore", { q: "x" }], { pages: [{ items: [card("b")] }] }, { updatedAt: 1000 });
  client.setQueryData(["card", "a"], card("a"));
  client.setQueryData(["note", "a"], { activity });
  const read = () => ({
    feed: client.getQueryData<Feed>(["explore", { q: "" }])!.pages[0].items.map(item => item.metrics),
    card: client.getQueryData<{ metrics: Likes }>(["card", "a"])!.metrics,
    note: client.getQueryData<Note>(["note", "a"])!.activity,
  });
  return { client, read };
}

/** Starts a like and returns the way to finish it. */
function startLike(client: QueryClient, change: LikeChange) {
  const { promise, resolve, reject } = Promise.withResolvers<void>();
  const done = client.getMutationCache().build(client, { mutationKey: likeKey, mutationFn: (_: LikeChange) => promise }).execute(change).catch(() => {});
  return { succeed: () => { resolve(); return done; }, fail: () => { reject(new Error("no")); return done; } };
}

test("a like reaches the note, its card and every feed that holds it", () => {
  const { client, read } = setup();
  const other = client.getQueryData(["explore", { q: "x" }]);
  patchLikes(client, "a", item => setLiked(item, true));
  assert.deepEqual(read(), {
    feed: [{ likes: 5, liked: true }, { likes: 4, liked: false }], card: { likes: 5, liked: true }, note: { views: 3, likes: 5, liked: true },
  });
  assert.equal(client.getQueryData(["explore", { q: "x" }]), other);
});

test("patching keeps the feed's age and leaves invalidated feeds stale", () => {
  const { client } = setup();
  patchLikes(client, "a", item => setLiked(item, true));
  assert.equal(client.getQueryState(["explore", { q: "" }])!.dataUpdatedAt, 1000);
  void client.invalidateQueries({ queryKey: ["explore"] });
  patchLikes(client, "a", item => setLiked(item, false));
  assert.equal(client.getQueryState(["explore", { q: "" }])!.dataUpdatedAt, 0);
});

test("a note from an API without like fields is left alone", () => {
  const { client, read } = setup({ views: 3 });
  patchLikes(client, "a", item => setLiked(item, true));
  assert.deepEqual(read().note, { views: 3 });
  assert.equal(read().card.likes, 5);
  assert.equal(hasLikes({ likes: 0, liked: false }), true);
  assert.equal(hasLikes(undefined), false);
});

test("setting a like twice counts once, and the server's numbers win", () => {
  const liked = setLiked({ likes: 1, liked: false }, true);
  assert.equal(setLiked(liked, true), liked);
  assert.deepEqual(setLiked({ likes: 0, liked: true }, false), { likes: 0, liked: false });
  assert.deepEqual(withLikes(liked, { likes: 9, liked: false }), { likes: 9, liked: false });
});

test("an answer that missed a like gets it back, whether the like is pending or just finished", async () => {
  const { client } = setup();
  const before = startLike(client, { id: "a", liked: true });
  const keep = watchLikes(client);
  const stale = { likes: 4, liked: false };
  assert.deepEqual(keep("a", stale), { likes: 5, liked: true });
  await before.succeed();
  assert.deepEqual(keep("a", stale), { likes: 5, liked: true });
  assert.deepEqual(keep("a", { likes: 5, liked: true }), { likes: 5, liked: true });
  assert.equal(keep("b", stale), stale);
});

test("failed likes and likes from before the request do not override the server", async () => {
  const { client } = setup();
  await startLike(client, { id: "a", liked: true }).succeed();
  const keep = watchLikes(client);
  const answer = { likes: 4, liked: false };
  assert.equal(keep("a", answer), answer);
  await startLike(client, { id: "a", liked: true }).fail();
  assert.equal(keep("a", answer), answer);
});
