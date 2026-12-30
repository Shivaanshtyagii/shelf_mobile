import { FlashList } from "@shopify/flash-list";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, RefreshControl, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MembersOnly } from "@/features/account/members-only";
import { Cover, coverHeight } from "@/features/discovery/cover";
import { NoteRowSkeleton } from "@/features/discovery/note-row";
import { message } from "@/lib/errors";
import { count, price, relative } from "@/lib/format";
import { Button, ColumnDivider, IconButton } from "@/ui/controls";
import { Notice, Skeleton } from "@/ui/feedback";
import { FilterBar, SearchBox } from "@/ui/filters";
import { Icon } from "@/ui/icon";
import { usePullToRefresh } from "@/ui/pull-to-refresh";
import { RowLink } from "@/ui/row-link";
import { Text } from "@/ui/text";
import { colors, column, space } from "@/ui/theme";
import { useToggleSaved } from "./bookmark";
import { allSaved, findSaved, savedDetails, savedFacts, savedFeed, savedGroups, savedRows, type SavedNote } from "./saved-notes";

const coverWidth = 84;

export function Saved() {
  return <MembersOnly title="Keep notes for later" reason="Sign in and your bookmarks from the web show up here too."><SavedNotes /></MembersOnly>;
}

function SavedNotes() {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const saved = useInfiniteQuery(savedFeed);
  const pull = usePullToRefresh(saved.refetch);
  const toggle = useToggleSaved();
  const [query, setQuery] = useState(allSaved);
  const all = savedRows(saved.data);
  const rows = findSaved(all, query);
  const narrowed = query.q !== "" || query.place !== "" || query.order !== allSaved.order;

  // A search over half of the notes would miss some, so the rest is loaded first.
  const { hasNextPage, isFetching, isFetchNextPageError, fetchNextPage } = saved;
  useEffect(() => { if (narrowed && hasNextPage && !isFetching && !isFetchNextPageError) void fetchNextPage(); }, [narrowed, hasNextPage, isFetching, isFetchNextPageError, fetchNextPage]);

  return (
    <FlashList style={styles.screen} data={rows} keyExtractor={note => note.id} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      maintainVisibleContentPosition={{ disabled: true }} contentContainerStyle={{ paddingBottom: bottom + space.xxl }}
      renderItem={({ item }) => <SavedRow note={item} onRemove={() => toggle(item.id, true)} />}
      ItemSeparatorComponent={ColumnDivider}
      onEndReached={() => { if (hasNextPage && !isFetching) void fetchNextPage(); }}
      refreshControl={<RefreshControl {...pull} />}
      ListHeaderComponent={
        <View style={styles.header}>
          <View>
            <Text variant="title" accessibilityRole="header">Saved</Text>
            {all.length > 0 && !hasNextPage && <Text variant="meta">{narrowed ? `${rows.length} of ${count(all.length, "note")}` : count(all.length, "note")}</Text>}
          </View>
          {all.length > 0 && (
            <>
              <SearchBox live value={query.q} label="Search saved notes" placeholder="Search saved notes" onSearch={q => setQuery(current => ({ ...current, q }))} />
              <FilterBar bleed applied={query} groups={savedGroups} cleared={{ ...allSaved, q: query.q }} onApply={setQuery} action="Show notes" />
            </>
          )}
        </View>
      }
      ListEmptyComponent={
        saved.isPending ? <>{[0, 1, 2, 3].map(row => <NoteRowSkeleton key={row} />)}</>
          : saved.isLoadingError ? <Notice title="Your saved notes didn’t load" action="Try again" onAction={() => void saved.refetch()}>{message(saved.error)}</Notice>
          : all.length > 0 ? <Notice title="No saved notes match">Try another word or fewer filters.</Notice>
          : <Notice title="Nothing saved yet" mood="sleep" action="Find notes" onAction={() => router.dismissTo("/")}>Tap the bookmark on a note to keep it here.</Notice>
      }
      ListFooterComponent={
        isFetchNextPageError ? (
          <View style={styles.footer}>
            <Text variant="meta">The rest of your saved notes didn’t load.</Text>
            <Button title="Load more" quiet onPress={() => void fetchNextPage()} />
          </View>
        )
        : saved.isFetchingNextPage ? <ActivityIndicator color={colors.shelf} accessibilityLabel="Loading more saved notes" style={styles.footer} /> : null} />
  );
}

/** Shows the title at once and fills in the rest. A note whose details don't load still says where and when it was shared. */
function SavedRow({ note, onRemove }: { note: SavedNote; onRemove: () => void }) {
  const details = useQuery(savedDetails(useQueryClient(), note.id));
  const facts = details.data && savedFacts(details.data);
  const place = note.scope === "CAMPUS_MATERIALS" ? "Campus" : "Explore";
  const shared = note.published_at ? `Shared ${relative(note.published_at)}` : undefined;
  return (
    <RowLink href={`/notes/${note.id}`} style={styles.row}
      accessibilityLabel={[note.title, facts?.topic || place, facts?.about, facts && `by ${facts.author}`, facts && price(facts.priceMinor)].filter(Boolean).join(", ")}
      accessibilityActions={[{ name: "remove", label: "Remove from saved" }]} onAccessibilityAction={event => { if (event.nativeEvent.actionName === "remove") onRemove(); }}>
      <Cover note={{ id: note.id, title: note.title, scope: note.scope ?? "EXPLORE", publishedAt: note.published_at }} width={coverWidth} />
      <View style={styles.text}>
        <Text variant="meta" numberOfLines={1} style={styles.topic}>{facts?.topic || place}</Text>
        <Text variant="item" numberOfLines={2}>{note.title}</Text>
        {facts ? <Text variant="meta" numberOfLines={1}>{[facts.about, `by ${facts.author}`].filter(Boolean).join(" · ")}</Text>
          : details.isPending ? <Skeleton width="70%" height={13} /> : shared && <Text variant="meta">{shared}</Text>}
        <View style={styles.facts}>
          {facts && <Text variant="label" color={facts.priceMinor ? colors.ink : colors.leaf}>{price(facts.priceMinor)}</Text>}
          {facts?.rating && (
            <View style={styles.rating}><Icon name="star" size={14} color={colors.star} filled /><Text variant="meta">{facts.rating.average} ({facts.rating.votes})</Text></View>
          )}
          <View style={styles.spacer} />
          <IconButton name="bookmark" label={`Remove ${note.title} from saved`} color={colors.leaf} filled onPress={onRemove} />
        </View>
      </View>
    </RowLink>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  header: { ...column, gap: space.lg, paddingVertical: space.lg },
  row: { ...column, flexDirection: "row", gap: space.lg, paddingVertical: space.lg, minHeight: coverHeight(coverWidth) + 2 * space.lg },
  text: { flex: 1, gap: 2 },
  topic: { color: colors.leaf, fontWeight: "600" },
  facts: { flexDirection: "row", alignItems: "center", gap: space.md, marginTop: "auto" },
  rating: { flexDirection: "row", alignItems: "center", gap: space.xs },
  spacer: { flex: 1 },
  footer: { alignSelf: "center", alignItems: "center", gap: space.md, paddingVertical: space.xl },
});
