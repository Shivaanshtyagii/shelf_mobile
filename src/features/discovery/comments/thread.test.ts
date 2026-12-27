import assert from "node:assert/strict";
import test from "node:test";
import { buildThreads, insertMention, mentionAt, mentionPieces, setLiked, withoutComment, type Comment } from "./thread.ts";

function comment(id: string, extra: Partial<Comment> = {}): Comment {
  return { id, materialId: "m", parentId: null, authorId: "a", content: id, mentions: [], likesCount: 0,
    isLikedByCurrentUser: false, createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z", ...extra };
}

test("groups replies under their root in the order they were written", () => {
  const list = [comment("old", { likesCount: 3 }), comment("r1", { parentId: "old" }),
    comment("new", { createdAt: "2026-02-01T00:00:00Z" }), comment("r2", { parentId: "old" }), comment("orphan", { parentId: "gone" })];
  assert.deepEqual(buildThreads(list, "top").map(t => [t.root.id, t.replies.map(r => r.id)]), [["old", ["r1", "r2"]], ["new", []]]);
  assert.deepEqual(buildThreads(list, "new").map(t => t.root.id), ["new", "old"]);
});

test("likes are idempotent and deleting a root removes its replies", () => {
  const liked = setLiked(comment("a", { likesCount: 1 }), true);
  assert.equal(setLiked(liked, true).likesCount, 2);
  assert.equal(setLiked(liked, false).likesCount, 1);
  assert.deepEqual(withoutComment([comment("a"), comment("b", { parentId: "a" }), comment("c")], "a").map(c => c.id), ["c"]);
});

test("highlights only confirmed mentions and ignores email addresses", () => {
  assert.deepEqual(mentionPieces("hi @Asha and @ghost, mail a@asha.in", ["asha"]).filter(p => p.mention).map(p => p.text), ["@Asha"]);
  assert.equal(mentionPieces("hi @Asha and @ghost", ["asha"]).map(p => p.text).join(""), "hi @Asha and @ghost");
});

test("finds and completes the mention at the cursor", () => {
  assert.deepEqual(mentionAt("hey @as", 7), { query: "as", start: 4, end: 7 });
  assert.equal(mentionAt("me@as", 5), undefined);
  assert.equal(insertMention("hey @as there", mentionAt("hey @as there", 6)!, "asha"), "hey @asha there");
});
