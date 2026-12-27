import { FlashList, type FlashListRef } from "@shopify/flash-list";
import { Stack, useRouter } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useEffect, useRef, useState } from "react";
import { Alert, StyleSheet, View, type ViewInstance } from "react-native";
import { KeyboardAvoidingView, KeyboardController, KeyboardEvents } from "react-native-keyboard-controller";
import { useMemberAction } from "@/features/account/session";
import { useToggleSaved } from "@/features/library/bookmark";
import { message } from "@/lib/errors";
import { noteLink, shareLink } from "@/lib/links";
import { IconButton } from "@/ui/controls";
import { Notice, showToast } from "@/ui/feedback";
import { HeartButton } from "@/ui/heart-button";
import { colors, space } from "@/ui/theme";
import { CommentsHeading, CommentSkeleton, CommentThread } from "./comments/comment-thread";
import { Composer, type ComposerHandle } from "./comments/composer";
import { useDeleteComment, useDiscussion, useLikeComment } from "./comments/data";
import { buildThreads, type Comment, type CommentSort, type Thread } from "./comments/thread";
import { useCard, useNote, useToggleLike } from "./data";
import { hasLikes } from "./likes";
import { NoteHeader } from "./note-header";

/** `shared` is a comment that a link points to. */
export function NoteScreen({ id, shared }: { id: string; shared?: string }) {
  const router = useRouter();
  const card = useCard(id);
  const note = useNote(id);
  const discussion = useDiscussion(id);
  const [sort, setSort] = useState<CommentSort>("top");
  const [open, setOpen] = useState<{ ids: string[]; latest?: string }>({ ids: [] });
  const list = useRef<FlashListRef<Thread>>(null);
  const composer = useRef<ComposerHandle>(null);
  const answering = useRef<number>(null);
  const arrived = useRef(false);
  const headerHeight = useHeaderHeight();
  const asMember = useMemberAction();
  const toggleLike = useToggleLike();
  const toggleSaved = useToggleSaved();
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

  const target = shared ? comments.find(comment => comment.id === shared) : undefined;
  const targetRoot = target && (target.parentId ?? target.id);
  const missing = shared !== undefined && discussion.isSuccess && !target;
  // A shared reply needs its thread open. Once is enough, so it can still be closed.
  const [opened, setOpened] = useState(false);
  if (target?.parentId && !opened) {
    setOpened(true);
    setOpen({ ids: [target.parentId] });
  }

  useEffect(() => {
    if (missing) showToast("That comment was deleted. Here’s the note it was on.");
  }, [missing]);

  useEffect(() => {
    if (!targetRoot || arrived.current) return;
    // The list draws rows as they come near, so bring the thread in first. Its layout then gives the exact place.
    const index = threads.findIndex(thread => thread.root.id === targetRoot);
    const timer = setTimeout(() => void list.current?.scrollToIndex({ index, animated: false, viewPosition: 0.2 }), 80);
    return () => clearTimeout(timer);
    // Only the first arrival scrolls. Later likes and replies must not pull the reader back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetRoot]);

  /** Runs when the shared comment is drawn, and once more when its thread has opened. */
  function showShared(node: ViewInstance) {
    if (arrived.current) return;
    setTimeout(() => node.measureInWindow((_x, y) => {
      if (arrived.current || y === undefined) return;
      arrived.current = true;
      list.current?.scrollToOffset({ offset: Math.max(0, (list.current.getAbsoluteLastScrollOffset() ?? 0) + y - headerHeight - 96), animated: true });
    }), 260);
  }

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
          <IconButton name="share" label="Share note" onPress={() => shareLink("Share this note", noteLink(id), `${title}\n${noteLink(id)}`)} />
        ),
      }} />
      <FlashList ref={list} data={threads} keyExtractor={thread => thread.root.id} extraData={open} style={styles.list} maintainVisibleContentPosition={{ disabled: true }}
        renderItem={({ item }) => (
          <CommentThread thread={item} people={people} expanded={open.ids.includes(item.root.id)} revealing={open.latest === item.root.id}
            canManage={comment => comment.authorId === viewerId || note.data?.owned === true}
            shared={shared} onSharedLayout={showShared} onShare={comment => shareLink("Share this comment", noteLink(id, comment.id))}
            // On top of this screen, so coming back finds the same comment in the same place.
            onProfile={member => router.push(`/members/${member}`)}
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
            color={saved ? colors.leaf : colors.ink} onPress={() => toggleSaved(id, saved)} />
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
