import { FlashList } from "@shopify/flash-list";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { RefreshControl, StyleSheet, View } from "react-native";
import { SignInNotice } from "@/features/account/members-only";
import { useMember } from "@/features/account/session";
import { BuddyTip } from "@/features/buddy/buddy-tip";
import { feedCards, useToggleLike } from "@/features/discovery/data";
import { NoteRow, NoteRowSkeleton } from "@/features/discovery/note-row";
import { useMarketplaceCatalog } from "@/features/listings/data";
import type { MaterialCollege } from "@/features/listings/model";
import { MessagesButton } from "@/features/messages/messages-button";
import { ApiError, message } from "@/lib/errors";
import { useSignedIn } from "@/lib/session";
import { Button, ColumnDivider } from "@/ui/controls";
import { Notice } from "@/ui/feedback";
import { FilterBar, SearchBox, Segments } from "@/ui/filters";
import { usePullToRefresh } from "@/ui/pull-to-refresh";
import { useTabInsets } from "@/ui/tab-insets";
import { Text } from "@/ui/text";
import { colors, column, space } from "@/ui/theme";
import { campusFeed } from "./data";
import { campusGroups } from "./filters";
import { ItemCard } from "./item-card";
import { campusFilterCount, campusLabel, emptyCampus, type CampusQuery } from "./query";

export function Campus() {
  const router = useRouter();
  const signedIn = useSignedIn();
  const viewer = useMember().data?.id;
  const toggleLike = useToggleLike();
  const { paddingTop } = useTabInsets();
  const [query, setQuery] = useState(() => emptyCampus("CAMPUS_MATERIALS"));
  const market = query.scope === "CAMPUS_MARKETPLACE";
  const guestMarket = market && !signedIn;
  const campus = useInfiniteQuery({ ...campusFeed(useQueryClient(), query), enabled: !guestMarket });
  const pull = usePullToRefresh(campus.refetch);
  const rows = campus.isLoadingError || guestMarket ? [] : feedCards(campus.data);
  const filters = campus.data?.pages[0]?.filters;
  const active = campusFilterCount(query);
  const catalog = useMarketplaceCatalog(market && signedIn).data ?? [];
  // The list of colleges is the same for every selection. Keeping it leaves a way out when one of them doesn't load.
  const [colleges, setColleges] = useState<MaterialCollege[]>([]);
  if (filters && filters.colleges !== colleges) setColleges(filters.colleges);
  const college = campusLabel(query, filters, colleges);

  function show(scope: CampusQuery["scope"]) {
    setQuery(emptyCampus(scope));
  }

  return (
    <FlashList style={styles.screen} data={rows} keyExtractor={card => card.id} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      maintainVisibleContentPosition={{ disabled: true }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingTop, paddingBottom: space.xxl }}
      ItemSeparatorComponent={ColumnDivider}
      onEndReached={() => { if (campus.hasNextPage && !campus.isFetching) void campus.fetchNextPage(); }}
      refreshControl={<RefreshControl {...pull} enabled={!guestMarket} progressViewOffset={paddingTop} />}
      renderItem={({ item }) => market ? <ItemCard item={item} own={item.ownerId === viewer} /> : <NoteRow note={item} onLike={toggleLike} />}
      ListHeaderComponent={
        <View style={styles.header}>
          <View style={styles.top}><Text variant="title" accessibilityRole="header">Campus</Text><MessagesButton /></View>
          <Segments options={{ CAMPUS_MATERIALS: "Materials", CAMPUS_MARKETPLACE: "Marketplace" }} value={query.scope} onChange={show} />
          <BuddyTip key={query.scope} screen={market ? "marketplace" : "campus"} />
          {!guestMarket && (
            <>
              <SearchBox key={query.scope} value={query.q} label="Search campus" placeholder={market ? "Search items" : "Search materials"} onSearch={q => setQuery({ ...query, q })} />
              <FilterBar bleed applied={query} groups={draft => campusGroups(draft, query, { filters, colleges, catalog })} cleared={{ ...emptyCampus(query.scope), q: query.q }} onApply={setQuery} />
            </>
          )}
          {college && <Text variant="meta">{college}</Text>}
        </View>
      }
      ListEmptyComponent={
        guestMarket ? <SignInNotice title="Your campus, your deals">Sign in and add your college to see what students nearby are selling.</SignInNotice>
          : campus.isPending ? <><NoteRowSkeleton /><NoteRowSkeleton /><NoteRowSkeleton /></>
          : campus.isLoadingError ? (
            market && campus.error instanceof ApiError && [403, 409].includes(campus.error.status)
              ? <Notice title="Choose your college" action="Edit profile" onAction={() => router.push("/profile")}>{message(campus.error)}</Notice>
              : <Notice title="Campus didn’t load" action="Try again" onAction={() => void campus.refetch()}>{message(campus.error)}</Notice>
          )
          : <Notice title={query.q || active ? "Nothing matches" : "Nothing here yet"} mood="sleep">{query.q || active ? "Try fewer filters." : "Things students share on campus appear here."}</Notice>
      }
      ListFooterComponent={campus.isFetchNextPageError ? <View style={styles.footer}><Button title="Load more" quiet onPress={() => void campus.fetchNextPage()} /></View> : null} />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  header: { ...column, gap: space.lg, paddingVertical: space.lg },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginRight: -11 },
  footer: { alignSelf: "center", paddingVertical: space.xl },
});
