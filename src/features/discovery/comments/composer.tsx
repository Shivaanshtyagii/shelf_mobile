import { useRouter } from "expo-router";
import { useImperativeHandle, useRef, useState, type Ref } from "react";
import { Keyboard, Pressable, StyleSheet, TextInput, View, type TextInputInstance } from "react-native";
import { useSignedIn } from "@/lib/session";
import { useDebounced } from "@/lib/use-debounced";
import { Avatar } from "@/ui/avatar";
import { Divider, IconButton } from "@/ui/controls";
import { dockInput, useDockPadding } from "@/ui/dock";
import { Text } from "@/ui/text";
import { colors, column, gutter, inputTint, space } from "@/ui/theme";
import { useEditComment, useMentionSuggestions, usePostComment } from "./data";
import { insertMention, maxCommentLength, mentionAt, type Comment } from "./thread";

type Target = { kind: "reply" | "edit"; comment: Comment; name: string };
export type ComposerHandle = { reply: (comment: Comment, name: string, username?: string) => void; edit: (comment: Comment) => void };

/** The bar under a note. `children` are the note's own reactions, which step aside while someone is writing. */
export function Composer({ ref, noteId, onPosted, children }: {
  ref: Ref<ComposerHandle>; noteId: string; onPosted: (parentId: string | null) => void; children?: React.ReactNode;
}) {
  const router = useRouter();
  const signedIn = useSignedIn();
  const dockPadding = useDockPadding();
  const input = useRef<TextInputInstance>(null);
  const [text, setText] = useState("");
  const [cursor, setCursor] = useState(0);
  const [focused, setFocused] = useState(false);
  const [target, setTarget] = useState<Target | null>(null);
  const post = usePostComment(noteId);
  const edit = useEditComment(noteId);

  const token = focused ? mentionAt(text, cursor) : undefined;
  const settledQuery = useDebounced(token?.query, 250);
  // Close the list at once when the cursor leaves a mention.
  const people = useMentionSuggestions(noteId, token && settledQuery);
  const content = text.trim();
  const writing = focused || text !== "" || target !== null;

  useImperativeHandle(ref, () => ({
    reply(comment, name, username) {
      setTarget({ kind: "reply", comment, name });
      // Replies sit one level deep, so an answer to a reply names the person it is for.
      if (comment.parentId && username && !text.includes("@" + username)) setText(`@${username} ${text}`);
      input.current?.focus();
    },
    edit(comment) {
      setTarget({ kind: "edit", comment, name: "" });
      setText(comment.content);
      input.current?.focus();
    },
  }), [text]);

  function cancel() {
    if (target?.kind === "edit") setText("");
    setTarget(null);
  }

  function submit() {
    if (!content || edit.isPending) return;
    if (target?.kind === "edit") {
      edit.mutate({ id: target.comment.id, content }, { onSuccess: () => { setText(""); setTarget(null); Keyboard.dismiss(); } });
      return;
    }
    const parentId = target ? target.comment.parentId ?? target.comment.id : null;
    const sent = { text, target };
    post.mutate({ content, parentId }, {
      // Give the words back if they did not arrive, unless something new is being written.
      onError: () => setText(current => {
        if (current) return current;
        setTarget(sent.target);
        return sent.text;
      }),
    });
    setText("");
    setTarget(null);
    Keyboard.dismiss();
    onPosted(parentId);
  }

  return (
    <View style={styles.dock}>
      <Divider />
      {people.length > 0 && (
        <View style={styles.people}>
          {people.slice(0, 4).map(person => (
            <Pressable key={person.id} accessibilityRole="button" accessibilityLabel={`Mention ${person.displayName}`}
              onPress={() => token && setText(insertMention(text, token, person.username))} style={({ pressed }) => [styles.person, pressed && styles.personPressed]}>
              <Avatar name={person.displayName} photo={person.photo} size={28} />
              <Text variant="label" numberOfLines={1} style={styles.personName}>{person.displayName}</Text>
              <Text variant="meta" numberOfLines={1}>@{person.username}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {target && (
        <View style={styles.target}>
          <Text variant="meta" numberOfLines={1} style={styles.targetText}>
            {target.kind === "edit" ? "Editing your comment" : `Replying to ${target.name}`}
          </Text>
          <IconButton name="close" label={target.kind === "edit" ? "Stop editing" : "Cancel reply"} color={colors.muted} onPress={cancel} />
        </View>
      )}
      <View style={[styles.bar, dockPadding]}>
        {signedIn ? (
          <TextInput ref={input} {...inputTint} value={text} onChangeText={setText} multiline maxLength={maxCommentLength}
            onSelectionChange={event => setCursor(event.nativeEvent.selection.end)}
            onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
            placeholder={target?.kind === "reply" ? "Write a reply" : "Add a comment"} placeholderTextColor={colors.muted} accessibilityLabel="Comment" style={dockInput} />
        ) : (
          <Pressable accessibilityRole="button" onPress={() => router.push("/sign-in")} style={[dockInput, styles.guest]}>
            <Text color={colors.muted}>Sign in to comment</Text>
          </Pressable>
        )}
        {signedIn && writing
          ? <IconButton name="send" label={target?.kind === "edit" ? "Save comment" : "Post comment"} color={content ? colors.leaf : colors.sage} onPress={submit} />
          : children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: { backgroundColor: colors.paper },
  bar: {
    ...column, flexDirection: "row", alignItems: "flex-end", gap: space.sm, paddingTop: space.sm,
  },
  guest: { justifyContent: "center", paddingTop: 0, paddingBottom: 0 },
  target: { flexDirection: "row", alignItems: "center", paddingLeft: gutter, paddingRight: space.sm },
  targetText: { flex: 1 },
  people: { paddingTop: space.xs },
  person: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 44, paddingHorizontal: gutter },
  personPressed: { backgroundColor: colors.sunken },
  personName: { flexShrink: 1 },
});
