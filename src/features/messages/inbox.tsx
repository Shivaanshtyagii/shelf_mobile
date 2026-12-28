import { useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MembersOnly } from "@/features/account/members-only";
import { message } from "@/lib/errors";
import { relative } from "@/lib/format";
import { useDebounced } from "@/lib/use-debounced";
import { Button, Divider } from "@/ui/controls";
import { Notice } from "@/ui/feedback";
import { Field } from "@/ui/field";
import { Failure, Loading } from "@/ui/page";
import { RowLink } from "@/ui/row-link";
import { Text } from "@/ui/text";
import { colors, column, space } from "@/ui/theme";
import { useHistory, usePeople } from "./data";
import { receipt } from "./entries";
import { PeerAvatar } from "./peer-avatar";

export function Inbox() {
  return <MembersOnly title="Messages" reason="Sign in to talk to other students."><Conversations /></MembersOnly>;
}

function Conversations() {
  const { bottom } = useSafeAreaInsets();
  const history = useHistory();
  const [search, setSearch] = useState("");
  const term = search.trim().replace(/^@/, "");
  const people = usePeople(useDebounced(term));
  const searching = term.length >= 2;
  return (
    <View style={styles.screen} onTouchStart={history.touched}>
      <FlatList data={searching ? [] : history.data?.entries ?? []} keyExtractor={entry => entry.peer} keyboardShouldPersistTaps="handled" ItemSeparatorComponent={Divider}
        contentContainerStyle={[styles.content, { paddingBottom: bottom + space.xxl }]}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text variant="title" accessibilityRole="header">Messages</Text>
            <Field label="Find someone" placeholder="Name or @username" value={search} onChangeText={setSearch} maxLength={80} />
            {searching && people.data?.map(person => (
              <RowLink key={person.id} href={`/messages/${person.id}`} style={styles.row}>
                <PeerAvatar name={person.display_name} peer={person.id} photo={person.photo_asset_id} />
                <View style={styles.text}><Text variant="label">{person.display_name}</Text><Text variant="meta">@{person.username}</Text></View>
              </RowLink>
            ))}
            {searching && people.data?.length === 0 && <Text variant="meta">Nobody with that name.</Text>}
            {searching && <Failure error={people.error} />}
            {/* A failed poll keeps the list on screen and says so. */}
            {history.isRefetchError && <Text variant="meta">{message(history.error)}</Text>}
          </View>
        }
        ListEmptyComponent={searching ? undefined : history.isPending || history.isLoadingError ? <Loading query={history} title="Your messages didn’t load" />
          : <Notice title="No conversations yet" mood="sleep">Find someone above, or message a student from their profile.</Notice>}
        ListFooterComponent={!searching && history.data?.more ? <Button title="More conversations" quiet busy={history.older.isPending} onPress={() => history.older.mutate()} /> : undefined}
        renderItem={({ item }) => (
          <RowLink href={`/messages/${item.peer}`} style={styles.row} accessibilityLabel={[item.display_name, item.unread_count && `${item.unread_count} unread`, item.body || item.filename].filter(Boolean).join(", ")}>
            <PeerAvatar name={item.display_name} peer={item.peer} photo={item.photo_asset_id} />
            <View style={styles.text}>
              <Text variant="label" numberOfLines={1}>{item.display_name}</Text>
              <Text variant="meta" numberOfLines={1} color={item.unread_count ? colors.ink : undefined}>{item.body || item.filename}</Text>
            </View>
            <View style={styles.side}>
              <Text variant="meta">{relative(item.sent_at)}</Text>
              <Text variant="meta" color={item.unread_count ? colors.leaf : undefined}>{item.unread_count ? `${item.unread_count} new` : receipt(item) ?? ""}</Text>
            </View>
          </RowLink>
        )} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: column,
  header: { gap: space.lg, paddingVertical: space.lg },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 64, paddingVertical: space.sm },
  text: { flex: 1 },
  side: { alignItems: "flex-end" },
});
