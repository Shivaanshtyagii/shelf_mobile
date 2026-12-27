import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { useMember, useMemberAction } from "@/features/account/session";
import { api } from "@/lib/api";
import { message } from "@/lib/errors";
import { showToast } from "@/ui/feedback";
import { setLiked, withoutComment, type Comment, type Discussion, type Person } from "./thread";

export function useDiscussion(noteId: string) {
  return useQuery({
    queryKey: ["comments", noteId],
    queryFn: ({ signal }) => api<Discussion>(`/notes/${noteId}/comments`, { signal }),
  });
}

/** Reads and patches one note's cached discussion. */
function useDiscussionCache(noteId: string) {
  const client = useQueryClient();
  const queryKey = ["comments", noteId];
  return {
    client, queryKey,
    patch: (change: (comments: Comment[]) => Comment[]) =>
      client.setQueryData<Discussion>(queryKey, data => data && { ...data, comments: change(data.comments) }),
  };
}

export function useLikeComment(noteId: string) {
  const { client, patch } = useDiscussionCache(noteId);
  const asMember = useMemberAction();
  const mutationKey = ["like-comment", noteId];
  const apply = (id: string, liked: boolean) => patch(comments => comments.map(comment => comment.id === id ? setLiked(comment, liked) : comment));
  const { mutate } = useMutation({
    mutationKey, scope: { id: "like-comment" },
    mutationFn: ({ id, liked }: { id: string; liked: boolean }) => api<Comment>(`/notes/${noteId}/comments/${id}/like?enabled=${liked}`, { method: "PUT" }),
    onMutate: ({ id, liked }) => { apply(id, liked); },
    onSuccess: saved => {
      if (client.isMutating({ mutationKey }) === 1) patch(comments => comments.map(comment => comment.id === saved.id ? saved : comment));
    },
    onError: (error, { id, liked }) => {
      apply(id, !liked);
      showToast(message(error));
    },
  });
  return (comment: Comment) => asMember(() => {
    const liked = !comment.isLikedByCurrentUser;
    if (liked) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    mutate({ id: comment.id, liked });
  });
}

export function usePostComment(noteId: string) {
  const { client, queryKey, patch } = useDiscussionCache(noteId);
  const member = useMember().data;
  return useMutation({
    mutationFn: (draft: { content: string; parentId: string | null }) => api<Comment>(`/notes/${noteId}/comments`, { method: "POST", body: draft }),
    onMutate: async ({ content, parentId }) => {
      await client.cancelQueries({ queryKey });
      const now = new Date().toISOString();
      const sending: Comment = {
        id: "sending-" + now, materialId: noteId, parentId, authorId: member?.id ?? "", content, mentions: [],
        likesCount: 0, isLikedByCurrentUser: false, createdAt: now, updatedAt: now, sending: true,
      };
      client.setQueryData<Discussion>(queryKey, data => data && {
        ...data, comments: [...data.comments, sending],
        people: member && !data.people[member.id]
          ? { ...data.people, [member.id]: { id: member.id, username: "", displayName: member.displayName } } : data.people,
      });
      return sending.id;
    },
    onSuccess: (saved, _draft, sendingId) => {
      patch(comments => comments.map(comment => comment.id === sendingId ? saved : comment));
      // First comment here: fetch the poster's username and photo, which the reply does not carry.
      if (!client.getQueryData<Discussion>(queryKey)?.people[saved.authorId]?.username) void client.invalidateQueries({ queryKey });
    },
    onError: (error, _draft, sendingId) => {
      patch(comments => comments.filter(comment => comment.id !== sendingId));
      showToast(message(error));
    },
  });
}

export function useEditComment(noteId: string) {
  const { patch } = useDiscussionCache(noteId);
  return useMutation({
    mutationFn: ({ id, content }: { id: string; content: string }) => api<Comment>(`/notes/${noteId}/comments/${id}`, { method: "PUT", body: { content } }),
    onSuccess: saved => patch(comments => comments.map(comment => comment.id === saved.id ? saved : comment)),
    onError: error => showToast(message(error)),
  });
}

export function useDeleteComment(noteId: string) {
  const { client, queryKey, patch } = useDiscussionCache(noteId);
  return useMutation({
    mutationFn: (id: string) => api(`/notes/${noteId}/comments/${id}`, { method: "DELETE" }),
    onMutate: async id => {
      await client.cancelQueries({ queryKey });
      patch(comments => withoutComment(comments, id));
    },
    onError: error => {
      showToast(message(error));
      void client.invalidateQueries({ queryKey });
    },
  });
}

/** `query` is undefined while the cursor is not on a mention. */
export function useMentionSuggestions(noteId: string, query: string | undefined) {
  const result = useQuery({
    queryKey: ["mentions", noteId, query], enabled: query !== undefined, placeholderData: keepPreviousData, staleTime: 60_000,
    queryFn: ({ signal }) => api<Person[]>(`/notes/${noteId}/comments/suggestions?q=${query}`, { signal }),
  });
  return query === undefined ? [] : result.data ?? [];
}
