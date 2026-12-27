import { FlashList, type FlashListRef } from "@shopify/flash-list";
import { Stack } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useEffect, useRef, useState } from "react";
import { Alert, Share, StyleSheet, View } from "react-native";
import { KeyboardAvoidingView, KeyboardController, KeyboardEvents } from "react-native-keyboard-controller";
import { useMemberAction } from "@/features/account/session";
import { webUrl } from "@/lib/config";
import { message } from "@/lib/errors";
import { IconButton } from "@/ui/controls";
import { Notice } from "@/ui/feedback";
import { HeartButton } from "@/ui/heart-button";
import { colors, space } from "@/ui/theme";
import { CommentsHeading, CommentSkeleton, CommentThread } from "./comments/comment-thread";
import { Composer, type ComposerHandle } from "./comments/composer";
import { useDeleteComment, useDiscussion, useLikeComment } from "./comments/data";
import { buildThreads, type Comment, type CommentSort, type Thread } from "./comments/thread";
import { useCard, useNote, useNoteToggle, useToggleLike } from "./data";
import { hasLikes } from "./likes";
import { NoteHeader } from "./note-header";

export function NoteScreen({ id }: { id: string }) {
  const card = useCard(id);
  const note = useNote(id);
  const discussion = useDiscussion(id);
  const [sort, setSort] = useState<CommentSort>("top");
  const [open, setOpen] = useState<{ ids: string[]; latest?: string }>({ ids: [] });
  const list = useRef<FlashListRef<Thread>>(null);
  const composer = useRef<ComposerHandle>(null);
  const answering = useRef<number>(null);
  const headerHeight = useHeaderHeight();
  const asMember = useMemberAction();
  const toggleLike = useToggleLike();
  const toggleSaved = useNoteToggle(id, "saved");
  const likeComment = useLikeComment(id);
  const deleteComment = useDeleteComment(id);

  function showAnswered() {
    if (answering.current !== null) list.current?.scrollToOffset({ offset: answering.current, animated: true });
    answering.current = null;
  }

  useEffect(() => {
    // The list can only scroll this far once the keyboard has made it shorter.
    const subscription = KeyboardEvents.addListener("keyboardDidShow", showAnswered);
    return () => subscription.remove();
  }, []);

  const { viewerId, people = {}, comments = [] } = discussion.data ?? {};
  const threads = buildThreads(comments, sort);
  const title = note.data?.note.title ?? card?.title;
  const saved = note.data?.author.saved ?? false;
  // The feed's copy covers the moment before the note arrives.
  const likes = hasLikes(note.data?.activity) ? note.data.activity : card?.metrics;
  const sendingId = comments.find(comment => comment.sending && !comment.parentId)?.id;

  useEffect(() => {
    if (sendingId) void list.current?.scrollToIndex({ index: 0, animated: true, viewPosition: 0.3 });
  }, [sendingId]);

  if (note.isLoadingError) {
    return (
      <View style={styles.screen}>
        <Notice title="This note didn’t open" action="Try again" onAction={() => void note.refetch()}>{message(note.error)}</Notice>
      </View>
    );
  }

  function toggleReplies(rootId: string) {
    setOpen(({ ids }) => ids.includes(rootId) ? { ids: ids.filter(open => open !== rootId) } : { ids: [...ids, rootId], latest: rootId });
  }

  function reply(comment: Comment, pageY: number) {
    const person = people[comment.authorId];
    asMember(() => {
      // Keep the end of the comment in view, just under the header, while its answer is written.
      answering.current = (list.current?.getAbsoluteLastScrollOffset() ?? 0) + pageY - headerHeight - 180;
      if (KeyboardController.isVisible()) showAnswered();
      composer.current?.reply(comment, person?.displayName ?? "this comment", person?.username);
    });
  }

  function manage(comment: Comment) {
    const own = comment.authorId === viewerId;
    const hasReplies = comments.some(other => other.parentId === comment.id);
    const confirmDelete = () => Alert.alert("Delete this comment?", hasReplies ? "Its replies are deleted too." : undefined, [
      { text: "Keep it", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => deleteComment.mutate(comment.id) },
    ]);
    if (!own) return confirmDelete();
    Alert.alert("Your comment", undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: confirmDelete },
      { text: "Edit", onPress: () => composer.current?.edit(comment) },
    ], { cancelable: true });
  }

  function showPosted(parentId: string | null) {
    if (parentId) setOpen(({ ids }) => ids.includes(parentId) ? { ids } : { ids: [...ids, parentId], latest: parentId });
    // A new comment has no likes yet, so only this order puts it first.
    else setSort("new");
  }

  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={headerHeight} style={styles.screen}>
      <Stack.Screen options={{
        headerRight: () => title && (
          <IconButton name="share" label="Share note" onPress={() => void Share.share({ message: `${title}\n${webUrl}/notes/${id}` })} />
        ),
      }} />
      <FlashList ref={list} data={threads} keyExtractor={thread => thread.root.id} extraData={open} style={styles.list} maintainVisibleContentPosition={{ disabled: true }}
        renderItem={({ item }) => (
          <CommentThread thread={item} people={people} expanded={open.ids.includes(item.root.id)} revealing={open.latest === item.root.id}
            canManage={comment => comment.authorId === viewerId || note.data?.owned === true}
            onToggle={toggleReplies} onLike={likeComment} onReply={reply} onMore={manage} />
        )}
        keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerStyle={styles.content}
        ListHeaderComponent={
          <>
            <NoteHeader card={card} detail={note.data} />
            <CommentsHeading total={comments.length} sort={sort} onSort={threads.length > 1 ? setSort : undefined} />
          </>
        }
        ListEmptyComponent={
          discussion.isPending ? <><CommentSkeleton /><CommentSkeleton /></>
            : discussion.isLoadingError ? <Notice title="Comments didn’t load" action="Try again" onAction={() => void discussion.refetch()}>{message(discussion.error)}</Notice>
            : <Notice title="No comments yet">Ask a question or say what helped.</Notice>
        } />
      <Composer ref={composer} noteId={id} onPosted={showPosted}>
        {likes && title && (
          <View style={styles.like}><HeartButton liked={likes.liked} likes={likes.likes} subject={title} size={24} onPress={() => toggleLike(id, !likes.liked)} /></View>
        )}
        {note.data && (
          <IconButton name="bookmark" label={saved ? "Remove from saved" : "Save note"} selected={saved} filled={saved}
            color={saved ? colors.leaf : colors.ink} onPress={() => toggleSaved(saved)} />
        )}
      </Composer>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  list: { flex: 1 },
  content: { paddingBottom: space.xxl },
  like: { minHeight: 44, justifyContent: "center", paddingLeft: space.xs },
});
