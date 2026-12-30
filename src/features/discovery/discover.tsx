import { FlashList } from "@shopify/flash-list";
import { ActivityIndicator, RefreshControl, StyleSheet, useWindowDimensions, View } from "react-native";
import { BuddyTip } from "@/features/buddy/buddy-tip";
import { message } from "@/lib/errors";
import { Button, Divider } from "@/ui/controls";
import { Notice } from "@/ui/feedback";
import { usePullToRefresh } from "@/ui/pull-to-refresh";
import { useTabInsets } from "@/ui/tab-insets";
import { Text } from "@/ui/text";
import { colors, gutter, space } from "@/ui/theme";
import { feedCards, useExplore, useToggleLike } from "./data";
import { NoteRow, NoteRowSkeleton } from "./note-row";
import { emptyQuery, isFiltered } from "./query";
import { useExploreQuery } from "./query-context";
import { SearchHeader } from "./search-header";
import { Shelf, ShelfSkeleton } from "./shelf";

const shelfSize = 6;

export function Discover() {
  const [query, setQuery] = useExploreQuery();
  const explore = useExplore(query);
  const pull = usePullToRefresh(explore.refetch);
  const toggleLike = useToggleLike();
  const { statusBar, paddingTop } = useTabInsets();
  const { width } = useWindowDimensions();

  const filtered = isFiltered(query);
  const searchOnly = !isFiltered({ ...query, q: "" });
  const notes = feedCards(explore.data);
  const shelved = !filtered && notes.length > shelfSize ? notes.slice(0, shelfSize) : [];
  const rows = explore.isLoadingError ? [] : notes.slice(shelved.length);

  return (
    <View style={styles.screen}>
      <FlashList data={rows} keyExtractor={note => note.id} numColumns={width >= 1000 ? 3 : width >= 680 ? 2 : 1}
        renderItem={({ item }) => <NoteRow note={item} onLike={toggleLike} />}
        ItemSeparatorComponent={Separator} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        // A new filter replaces every row, so there is no row worth holding in place.
        maintainVisibleContentPosition={{ disabled: true }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingTop, paddingBottom: space.xxl }}
        onEndReached={() => { if (explore.hasNextPage && !explore.isFetching) void explore.fetchNextPage(); }} onEndReachedThreshold={0.6}
        refreshControl={<RefreshControl {...pull} progressViewOffset={paddingTop} />}
        style={explore.isPlaceholderData && styles.updating}
        ListHeaderComponent={
          <>
            <SearchHeader key={query.q} published={explore.data?.pages[0]?.exploreFilters} />
            <View style={styles.tip}><BuddyTip screen="discover" /></View>
            {!filtered && explore.isPending && <ShelfSkeleton />}
            {shelved.length > 0 && <Shelf notes={shelved} />}
            {rows.length > 0 && <Text variant="heading" accessibilityRole="header" style={styles.heading}>
              {filtered ? "Matching notes" : "More to read"}
            </Text>}
          </>
        }
        ListEmptyComponent={
          explore.isPending ? <View style={styles.loading}>{[0, 1, 2, 3].map(row => <NoteRowSkeleton key={row} />)}</View>
            : explore.isLoadingError ? <Notice title="The shelf didn’t load" action="Try again" onAction={() => void explore.refetch()}>{message(explore.error)}</Notice>
            : filtered ? (
              <Notice title="No notes match" action={searchOnly ? "Clear search" : "Clear filters"} onAction={() => setQuery(emptyQuery)}>
                {searchOnly ? "Check the spelling, or search for the subject instead." : "Try a broader exam or fewer filters."}
              </Notice>
            )
            : <Notice title="The shelf is empty" mood="sleep">Notes appear here as soon as students publish them.</Notice>
        }
        ListFooterComponent={
          explore.isFetchNextPageError ? <View style={styles.footer}><Button title="Load more" quiet onPress={() => void explore.fetchNextPage()} /></View>
            : explore.isFetchingNextPage ? <ActivityIndicator color={colors.shelf} style={styles.footer} /> : null
        } />
      <View style={[styles.statusBar, { height: statusBar }]} />
    </View>
  );
}

function Separator() {
  return <View style={styles.separator}><Divider /></View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  updating: { opacity: 0.55 },
  tip: { paddingHorizontal: gutter, paddingBottom: space.sm },
  heading: { paddingHorizontal: gutter, paddingTop: space.xl, paddingBottom: space.xs },
  loading: { paddingTop: space.lg },
  separator: { paddingHorizontal: gutter },
  footer: { alignSelf: "center", paddingVertical: space.xl },
  statusBar: { position: "absolute", top: 0, left: 0, right: 0, backgroundColor: colors.paper },
});
