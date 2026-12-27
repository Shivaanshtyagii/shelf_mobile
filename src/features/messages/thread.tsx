import { useMutation } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import * as Sharing from "expo-sharing";
import { useState } from "react";
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { MembersOnly } from "@/features/account/members-only";
import { useMember } from "@/features/account/session";
import { usePickups } from "@/features/pickup/data";
import { PickupList } from "@/features/pickup/pickup-list";
import { message } from "@/lib/errors";
import { count } from "@/lib/format";
import { messageFile } from "@/lib/note-files";
import { pickDocument } from "@/lib/pick-files";
import { attachmentTypes, limits, type Attachment } from "@/lib/uploads";
import { Button, Chip, Divider, IconButton } from "@/ui/controls";
import { dockInput, useDockPadding } from "@/ui/dock";
import { Notice, showToast } from "@/ui/feedback";
import { Failure, Loading } from "@/ui/page";
import { RowLink } from "@/ui/row-link";
import { Text } from "@/ui/text";
import { colors, gutter, inputTint, readingWidth, space } from "@/ui/theme";
import { useHistory, useMarkRead, usePerson, useSendMessage } from "./data";
import { hidesUnread, receipt, type Entry } from "./entries";
import { PeerAvatar } from "./peer-avatar";

export function Thread({ peer }: { peer: string }) {
  return <MembersOnly title="Messages" reason="Sign in to talk to other students."><Conversation peer={peer} /></MembersOnly>;
}

function Conversation({ peer }: { peer: string }) {
  const headerHeight = useHeaderHeight();
  const history = useHistory(peer);
  const entries = history.data?.entries ?? [];
  const person = usePerson(peer, history.isSuccess && entries.length === 0);
  const pickups = usePickups(peer).data?.filter(pickup => pickup.status === "REQUESTED" || pickup.status === "ACCEPTED") ?? [];
  useMarkRead(peer, history.data, history.focused);
  const viewer = useMember().data?.id;
  const { height } = useWindowDimensions();
  const [showPickups, setShowPickups] = useState(false);
  const [suggestion, setSuggestion] = useState<{ text: string }>();
  const name = entries[0]?.peer_name ?? entries.find(entry => !entry.outgoing)?.display_name ?? person.data?.displayName ?? "";

  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={headerHeight} style={styles.screen}>
      <Stack.Screen options={{ title: "" }} />
      <View style={styles.screen} onTouchStart={history.touched}>
        {name !== "" && (
          <RowLink href={`/members/${peer}`} style={styles.person} accessibilityLabel={`${name}, profile`}>
            <PeerAvatar name={name} peer={peer} photo={entries[0]?.peer_photo_asset_id ?? person.data?.photoAssetId} />
            <Text variant="heading" numberOfLines={1} style={styles.flex}>{name}</Text>
          </RowLink>
        )}
        {pickups.length > 0 && viewer && (
          <View style={styles.pickups}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.quick}>
              <Chip label={`${count(pickups.length, "pickup")} in progress`} selected={showPickups} onPress={() => setShowPickups(!showPickups)} />
              {["Can we meet at the library?", "What time works for you?"].map(text => <Chip key={text} label={text} onPress={() => setSuggestion({ text })} />)}
            </ScrollView>
            {showPickups && <ScrollView style={{ maxHeight: height * 0.42 }} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.pickupList}><PickupList pickups={pickups} viewer={viewer} /></ScrollView>}
          </View>
        )}
        <Divider />
        {history.isRefetchError && <Text variant="meta" style={styles.notice}>{message(history.error)}</Text>}
        {history.isPending || history.isLoadingError ? <View style={[styles.flex, styles.notice]}><Loading query={history} title="This conversation didn’t load" /></View>
          : person.isError ? <View style={styles.flex}><Notice title="You can’t message this member">{message(person.error)}</Notice></View>
          : entries.length === 0 ? <View style={styles.flex}><Notice title="Say hello">Your messages are only between the two of you.</Notice></View>
          : (
            <FlatList inverted style={styles.flex} data={entries} keyExtractor={entry => String(entry.id)} contentContainerStyle={styles.messages} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive"
              ListFooterComponent={history.data?.more ? <Button title={hidesUnread(history.data) ? "Earlier unread messages" : "Earlier messages"} quiet busy={history.older.isPending} onPress={() => history.older.mutate()} /> : undefined}
              renderItem={({ item }) => <Bubble entry={item} />} />
          )}
      </View>
      {!person.isError && <Composer peer={peer} suggestion={suggestion} />}
    </KeyboardAvoidingView>
  );
}

function Bubble({ entry }: { entry: Entry }) {
  const open = useMutation({
    mutationFn: async () => Sharing.shareAsync(await messageFile(entry.id, entry.filename!)),
    onError: error => showToast(message(error)),
  });
  const color = entry.outgoing ? colors.paper : colors.ink;
  const time = new Date(entry.sent_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  return (
    <View style={[styles.bubble, entry.outgoing ? styles.outgoing : styles.incoming]}>
      {entry.body !== "" && <Text selectable color={color}>{entry.body}</Text>}
      {entry.filename && <Button title={entry.filename} icon="download" quiet busy={open.isPending} onPress={() => open.mutate()} />}
      <Text variant="meta" color={entry.outgoing ? colors.sage : undefined}>{[time, receipt(entry)].filter(Boolean).join(", ")}</Text>
    </View>
  );
}

/** A `suggestion` fills the box, so it can still be changed before it is sent. */
function Composer({ peer, suggestion }: { peer: string; suggestion?: { text: string } }) {
  const dockPadding = useDockPadding();
  const [text, setText] = useState("");
  const [file, setFile] = useState<Attachment>();
  const [used, setUsed] = useState(suggestion);
  if (used !== suggestion) {
    setUsed(suggestion);
    if (suggestion) setText(text.trim() ? `${text.trim()} ${suggestion.text}` : suggestion.text);
  }
  const send = useSendMessage(peer);
  const pick = useMutation({
    mutationFn: () => pickDocument(attachmentTypes, limits.messagePdf),
    onSuccess: chosen => { if (chosen) setFile(chosen); },
    onError: error => showToast(message(error)),
  });
  const ready = !send.isPending && (text.trim() !== "" || file !== undefined);

  function submit() {
    // The words stay until the server has them.
    if (ready) send.mutate({ body: text.trim(), file }, { onSuccess: () => { setText(""); setFile(undefined); } });
  }

  return (
    <View>
      <Divider />
      <View style={[styles.composer, dockPadding]}>
        <Failure error={send.error} />
        {file && (
          <View style={styles.bar}>
            <Text variant="meta" numberOfLines={1} style={styles.flex}>{file.name}</Text>
            <IconButton name="close" label="Remove file" color={colors.muted} onPress={() => setFile(undefined)} />
          </View>
        )}
        <View style={styles.bar}>
          <IconButton name="attach" label="Attach a PDF or photo" color={colors.muted} onPress={() => { if (!send.isPending) pick.mutate(); }} />
          <TextInput {...inputTint} value={text} onChangeText={setText} editable={!send.isPending} multiline maxLength={2000} placeholder="Write a message" placeholderTextColor={colors.muted} accessibilityLabel="Message" style={dockInput} />
          {send.isPending ? <View style={styles.sending}><ActivityIndicator color={colors.shelf} /></View>
            : <IconButton name="send" label="Send message" color={ready ? colors.leaf : colors.sage} onPress={submit} />}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  person: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 52, paddingHorizontal: gutter, paddingVertical: space.sm },
  pickups: { paddingBottom: space.sm },
  quick: { gap: space.sm, paddingHorizontal: gutter },
  pickupList: { paddingHorizontal: gutter },
  notice: { paddingHorizontal: gutter, paddingVertical: space.sm },
  messages: { width: "100%", maxWidth: readingWidth, alignSelf: "center", gap: space.sm, padding: gutter },
  bubble: { maxWidth: "84%", gap: space.xs, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, borderCurve: "continuous" },
  outgoing: { alignSelf: "flex-end", backgroundColor: colors.shelf },
  incoming: { alignSelf: "flex-start", backgroundColor: colors.sunken },
  composer: { gap: space.sm, width: "100%", maxWidth: readingWidth, alignSelf: "center", paddingHorizontal: space.md, paddingTop: space.sm },
  bar: { flexDirection: "row", alignItems: "flex-end", gap: space.xs },
  sending: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
