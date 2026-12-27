export type Person = { id: string; username: string; displayName: string; photo?: string | null };

export type Comment = {
  id: string; materialId: string; parentId: string | null; authorId: string;
  content: string; mentions: string[]; likesCount: number; isLikedByCurrentUser: boolean;
  createdAt: string; updatedAt: string; sending?: boolean;
};

export type Discussion = { viewerId: string | null; people: Record<string, Person>; comments: Comment[] };
export type Thread = { root: Comment; replies: Comment[] };
export type CommentSort = "top" | "new";

export const maxCommentLength = 2000;

/** The API returns a flat list, oldest first, with one level of replies. */
export function buildThreads(comments: Comment[], sort: CommentSort): Thread[] {
  const threads = new Map<string, Thread>();
  for (const comment of comments) if (!comment.parentId) threads.set(comment.id, { root: comment, replies: [] });
  for (const comment of comments) if (comment.parentId) threads.get(comment.parentId)?.replies.push(comment);
  return [...threads.values()].sort((a, b) =>
    (sort === "top" ? b.root.likesCount - a.root.likesCount : 0) || Date.parse(b.root.createdAt) - Date.parse(a.root.createdAt));
}

export function setLiked(comment: Comment, liked: boolean): Comment {
  if (comment.isLikedByCurrentUser === liked) return comment;
  return { ...comment, isLikedByCurrentUser: liked, likesCount: comment.likesCount + (liked ? 1 : -1) };
}

/** Deleting a comment also deletes its replies on the server. */
export function withoutComment(comments: Comment[], id: string) {
  return comments.filter(comment => comment.id !== id && comment.parentId !== id);
}

const handle = /(?<![A-Za-z0-9_@])(@[A-Za-z0-9_]{1,64})(?![A-Za-z0-9_])/;

/** Splits text into plain pieces and the mentions the server confirmed. */
export function mentionPieces(content: string, mentions: string[]) {
  return content.split(handle).filter(Boolean)
    .map(text => ({ text, mention: handle.test(text) && mentions.includes(text.slice(1).toLowerCase()) }));
}

export type MentionToken = { start: number; end: number; query: string };

export function mentionAt(text: string, cursor: number): MentionToken | undefined {
  const match = text.slice(0, cursor).match(/(?<![A-Za-z0-9_@])@([A-Za-z0-9_]{0,64})$/);
  if (!match) return;
  const tail = text.slice(cursor).match(/^[A-Za-z0-9_]*/)![0];
  return { query: match[1], start: cursor - match[0].length, end: cursor + tail.length };
}

export function insertMention(text: string, token: MentionToken, username: string) {
  return text.slice(0, token.start) + "@" + username + " " + text.slice(token.end).replace(/^ /, "");
}
