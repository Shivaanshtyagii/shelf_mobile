import { useRef } from "react";
import { Pressable, StyleSheet, View, type ViewInstance } from "react-native";
import Animated, { FadeInUp } from "react-native-reanimated";
import { compact, count, relative } from "@/lib/format";
import { Avatar } from "@/ui/avatar";
import { IconButton } from "@/ui/controls";
import { Skeleton } from "@/ui/feedback";
import { HeartButton } from "@/ui/heart-button";
import { Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable-scale";
import { Text } from "@/ui/text";
import { colors, column, motion, radius, space } from "@/ui/theme";
import { mentionPieces, type Comment, type Person, type Thread } from "./thread";

export type CommentActions = {
  onLike: (comment: Comment) => void;
  onReply: (comment: Comment, pageY: number) => void;
  onMore: (comment: Comment) => void;
  onShare: (comment: Comment) => void;
  /** With a member's id, or the username someone mentioned. */
  onProfile: (member: string) => void;
};

type ThreadProps = CommentActions & {
  thread: Thread; people: Record<string, Person>; canManage: (comment: Comment) => boolean;
  expanded: boolean; revealing: boolean; onToggle: (rootId: string) => void;
  /** The comment a link points to, and where it ended up on screen. */
  shared?: string; onSharedLayout?: (node: ViewInstance) => void;
};

const reveal = FadeInUp.duration(200).easing(motion.outEasing);

/** One list item: a comment and, when open, its replies. */
export function CommentThread({ thread: { root, replies }, people, canManage, expanded, revealing, onToggle, shared, onSharedLayout, ...actions }: ThreadProps) {
  const mark = (id: string) => id === shared ? { shared: true, onSharedLayout } : undefined;
  return (
    <View style={styles.thread}>
      <CommentView comment={root} person={people[root.authorId]} manageable={canManage(root)} size={36} {...mark(root.id)} {...actions} />
      {replies.length > 0 && (
        <PressableScale onPress={() => onToggle(root.id)} accessibilityState={{ expanded }} style={styles.toggle}>
          <View style={[styles.chevron, expanded && styles.chevronOpen]}><Icon name="chevron" size={16} color={colors.leaf} /></View>
          <Text variant="label" color={colors.leaf} style={styles.toggleLabel}>
            {expanded ? "Hide replies" : replies.length === 1 ? "1 reply" : `${compact(replies.length)} replies`}
          </Text>
        </PressableScale>
      )}
      {expanded && (
        // Only plays for the thread that was just tapped. Rows scrolling back into view stay still.
        <Animated.View entering={revealing ? reveal : undefined} style={styles.replies}>
          {replies.map(reply => (
            <CommentView key={reply.id} comment={reply} person={people[reply.authorId]} manageable={canManage(reply)} size={28} {...mark(reply.id)} {...actions} />
          ))}
        </Animated.View>
      )}
    </View>
  );
}

function CommentView({ comment, person, manageable, size, shared = false, onSharedLayout, onLike, onReply, onMore, onShare, onProfile }: CommentActions & {
  comment: Comment; person?: Person; manageable: boolean; size: number; shared?: boolean; onSharedLayout?: (node: ViewInstance) => void;
}) {
  const name = person?.displayName ?? "ShelfHub member";
  const view = useRef<ViewInstance>(null);
  const openAuthor = () => onProfile(comment.authorId);
  return (
    <View ref={view} style={[styles.comment, comment.sending && styles.sending]} onLayout={() => { if (shared && view.current) onSharedLayout?.(view.current); }}>
      {shared && <Animated.View style={[styles.highlight, glow]} pointerEvents="none" />}
      {/* The name beside it is the same link, so a screen reader hears it once. */}
      <Pressable disabled={!person} onPress={openAuthor} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.avatar}>
        <Avatar name={name} photo={person?.photo} size={size} />
      </Pressable>
      <View style={styles.text}>
        <View style={styles.byline}>
          <Text variant="label" numberOfLines={1} style={styles.name} suppressHighlighting
            {...person && { onPress: openAuthor, accessibilityRole: "link", accessibilityLabel: `${name}, profile` }}>{name}</Text>
          <Text variant="meta">{comment.sending ? "Sending" : relative(comment.createdAt)}{comment.updatedAt !== comment.createdAt ? ", edited" : ""}</Text>
        </View>
        <Text selectable style={styles.content}>
          {mentionPieces(comment.content, comment.mentions).map((piece, index) =>
            piece.mention ? <Text key={index} color={colors.leaf} style={styles.mention} accessibilityRole="link" onPress={() => onProfile(piece.text.slice(1).toLowerCase())}>{piece.text}</Text> : piece.text)}
        </Text>
        {/* Keeps its height while sending, so nothing moves when the actions arrive. */}
        <View style={styles.actions}>
          {!comment.sending && (
            <>
              <HeartButton key={comment.id} size={17} liked={comment.isLikedByCurrentUser} likes={comment.likesCount} subject={`comment by ${name}`} onPress={() => onLike(comment)} />
              <PressableScale onPress={event => onReply(comment, event.nativeEvent.pageY)} hitSlop={{ top: 4, bottom: 4, left: 8, right: 8 }} accessibilityLabel={`Reply to ${name}`} style={styles.reply}>
                <Text variant="meta" style={styles.replyLabel}>Reply</Text>
              </PressableScale>
              <PressableScale onPress={() => onShare(comment)} hitSlop={{ top: 4, bottom: 4, left: 8, right: 8 }} accessibilityLabel={`Share comment by ${name}`} style={styles.reply}>
                <Text variant="meta" style={styles.replyLabel}>Share</Text>
              </PressableScale>
              <View style={styles.spacer} />
              {manageable && <IconButton name="more" label={`More for comment by ${name}`} color={colors.muted} onPress={() => onMore(comment)} />}
            </>
          )}
        </View>
      </View>
    </View>
  );
}

export function CommentsHeading({ total, sort, onSort }: { total?: number; sort: "top" | "new"; onSort?: (sort: "top" | "new") => void }) {
  return (
    <View style={[styles.thread, styles.heading]}>
      <Text variant="heading" accessibilityRole="header" style={styles.spacer}>{total ? count(total, "comment") : "Comments"}</Text>
      {onSort && (["top", "new"] as const).map(option => (
        <PressableScale key={option} onPress={() => onSort(option)} hitSlop={6} accessibilityState={{ selected: sort === option }} style={styles.sort}>
          <Text variant="label" color={sort === option ? colors.ink : colors.muted}>{option === "top" ? "Top" : "Newest"}</Text>
          <View style={[styles.underline, sort === option && styles.underlined]} />
        </PressableScale>
      ))}
    </View>
  );
}

export function CommentSkeleton() {
  return (
    <View style={[styles.thread, styles.comment]}>
      <Skeleton width={36} height={36} round={18} />
      <View style={styles.loading}><Skeleton width={120} height={13} /><Skeleton width="90%" height={14} /><Skeleton width="55%" height={14} /></View>
    </View>
  );
}

const indent = 36 + space.md;

/** Marks a comment opened from a link, then fades. It is a colour, so it also suits reduced motion. */
const glow = {
  animationName: { from: { opacity: 1 }, "60%": { opacity: 1 }, to: { opacity: 0 } }, animationDuration: 3200, animationFillMode: "forwards",
} as const;

const styles = StyleSheet.create({
  thread: { ...column, paddingVertical: space.sm },
  comment: { flexDirection: "row", gap: space.md },
  sending: { opacity: 0.55 },
  highlight: { position: "absolute", top: -space.sm, bottom: 0, left: -space.sm, right: -space.sm, borderRadius: radius.control, backgroundColor: colors.sageSoft },
  avatar: { alignSelf: "flex-start" },
  text: { flex: 1 },
  byline: { flexDirection: "row", alignItems: "baseline", gap: space.sm },
  name: { flexShrink: 1 },
  content: { fontSize: 15, lineHeight: 22 },
  mention: { fontWeight: "600", fontSize: 15 },
  actions: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: space.md },
  reply: { minHeight: 36, justifyContent: "center" },
  replyLabel: { fontWeight: "600" },
  spacer: { flex: 1 },
  toggle: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: space.xs, minHeight: 40, marginLeft: indent },
  toggleLabel: { fontSize: 14 },
  chevron: { transform: [{ rotate: "0deg" }] },
  chevronOpen: { transform: [{ rotate: "180deg" }] },
  replies: { gap: space.xs, paddingLeft: indent, paddingTop: space.xs },
  heading: { flexDirection: "row", alignItems: "center", gap: space.lg, paddingTop: space.xxl },
  sort: { minHeight: 32, justifyContent: "center" },
  underline: { height: 2, borderRadius: 1, marginTop: 2, backgroundColor: "transparent" },
  underlined: { backgroundColor: colors.shelf },
  loading: { flex: 1, gap: space.sm, paddingTop: space.xs },
});
