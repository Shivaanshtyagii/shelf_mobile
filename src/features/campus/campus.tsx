import { FlashList } from "@shopify/flash-list";
import { keepPreviousData, useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { RefreshControl, StyleSheet, TextInput, View } from "react-native";
import { SignInNotice } from "@/features/account/members-only";
import { useMember } from "@/features/account/session";
import { feedCards, loadFeedPage, nextFeedPage, useToggleLike } from "@/features/discovery/data";
import { NoteRow, NoteRowSkeleton } from "@/features/discovery/note-row";
import { sorts } from "@/features/discovery/query";
import { useMarketplaceCatalog } from "@/features/listings/data";
import { ItemPicker } from "@/features/listings/item-picker";
import { itemConditions, materialTypes, saleTypes, type ListingPage } from "@/features/listings/model";
import { ApiError, message } from "@/lib/errors";
import { keysOf } from "@/lib/keys-of";
import { useSignedIn } from "@/lib/session";
import { Button, Chip, ColumnDivider, IconButton } from "@/ui/controls";
import { Notice } from "@/ui/feedback";
import { Choices } from "@/ui/field";
import { usePullToRefresh } from "@/ui/pull-to-refresh";
import { useTabInsets } from "@/ui/tab-insets";
import { Text } from "@/ui/text";
import { colors, column, inputTint, radius, space } from "@/ui/theme";
import { ItemCard } from "./item-card";
import { campusFilterCount, campusParams, emptyCampus, withCampusFilter, type CampusQuery } from "./query";

function useCampus(query: CampusQuery, enabled: boolean) {
  const client = useQueryClient();
  return useInfiniteQuery({
    queryKey: ["campus", query], enabled, initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => loadFeedPage(client, "/campus?" + campusParams(query, pageParam), signal),
    getNextPageParam: nextFeedPage,
    // The other scope's results are a different kind of thing, so never show them while these load.
    placeholderData: (previous, last) => (last?.queryKey[1] as CampusQuery | undefined)?.scope === query.scope ? keepPreviousData(previous) : undefined,
  });
}

export function Campus() {
  const router = useRouter();
  const signedIn = useSignedIn();
  const viewer = useMember().data?.id;
  const toggleLike = useToggleLike();
  const { paddingTop } = useTabInsets();
  const [query, setQuery] = useState(() => emptyCampus("CAMPUS_MATERIALS"));
  const [text, setText] = useState("");
  const [filtering, setFiltering] = useState(false);
  const market = query.scope === "CAMPUS_MARKETPLACE";
  const guestMarket = market && !signedIn;
  const campus = useCampus(query, !guestMarket);
  const pull = usePullToRefresh(campus.refetch);
  const rows = campus.isLoadingError || guestMarket ? [] : feedCards(campus.data);
  const filters = campus.data?.pages[0]?.filters;
  const active = campusFilterCount(query);

  function show(scope: CampusQuery["scope"]) {
    setQuery(emptyCampus(scope));
    setText("");
    setFiltering(false);
  }

  const college = filters?.colleges.find(row => row.id === (query.college || filters.selectedCollegeId));
  return (
    <FlashList style={styles.screen} data={rows} keyExtractor={card => card.id} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      maintainVisibleContentPosition={{ disabled: true }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingTop, paddingBottom: space.xxl }}
      ItemSeparatorComponent={ColumnDivider}
      onEndReached={() => { if (campus.hasNextPage && !campus.isFetching) void campus.fetchNextPage(); }}
      refreshControl={<RefreshControl {...pull} enabled={!guestMarket} progressViewOffset={paddingTop} />}
      renderItem={({ item }) => market ? <ItemCard item={item} own={item.ownerId === viewer} /> : <NoteRow note={item} onLike={toggleLike} />}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text variant="title" accessibilityRole="header">Campus</Text>
          <View style={styles.chips}>
            <Chip label="Materials" selected={!market} onPress={() => show("CAMPUS_MATERIALS")} />
            <Chip label="Marketplace" selected={market} onPress={() => show("CAMPUS_MARKETPLACE")} />
          </View>
          {!guestMarket && (
            <View style={styles.search}>
              <TextInput {...inputTint} value={text} onChangeText={setText} onSubmitEditing={() => setQuery({ ...query, q: text.trim() })} maxLength={120} returnKeyType="search" autoCorrect={false}
                placeholder={market ? "Search items" : "Search materials"} placeholderTextColor={colors.muted} accessibilityLabel="Search campus" style={styles.input} />
              {text !== "" && <IconButton name="close" label="Clear search" color={colors.muted} onPress={() => { setText(""); setQuery({ ...query, q: "" }); }} />}
              <IconButton name="filters" label={active ? `Filters, ${active} on` : "Filters"} selected={active > 0} color={active ? colors.leaf : colors.ink} onPress={() => setFiltering(!filtering)} />
            </View>
          )}
          {!market && filters && <Text variant="meta">{college ? college.name : "All colleges"}</Text>}
          {filtering && <Filters key={query.scope} applied={query} filters={filters} onApply={next => { setQuery(next); setFiltering(false); }} />}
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

/** Edits a copy and applies it once, so choosing three filters costs one request. */
function Filters({ applied, filters, onApply }: { applied: CampusQuery; filters: ListingPage["filters"]; onApply: (query: CampusQuery) => void }) {
  const [draft, setDraft] = useState(applied);
  const market = draft.scope === "CAMPUS_MARKETPLACE";
  const catalog = useMarketplaceCatalog(market).data ?? [];
  const pick = (key: Parameters<typeof withCampusFilter>[1]) => (value: string) => setDraft(withCampusFilter(draft, key, value));
  const colleges = filters?.colleges ?? [];
  // Branches and semesters belong to the college that is loaded, not to one just picked here.
  const sameCollege = draft.college === applied.college;
  return (
    <View style={styles.filters}>
      <Choices title="Sort by" required options={keysOf(sorts)} labels={sorts} value={draft.sort} onChange={sort => sort && setDraft({ ...draft, sort })} />
      {market ? (
        <>
          <ItemPicker catalog={catalog} category={draft.category} subcategory={draft.subcategory} item={draft.item} onPick={(level, value) => pick(level)(value)} />
          <Choices title="Condition" options={Object.keys(itemConditions)} labels={itemConditions as Record<string, string>} value={draft.condition} onChange={pick("condition")} />
          <Choices title="Price" options={Object.keys(saleTypes)} labels={saleTypes as Record<string, string>} value={draft.saleType} onChange={pick("saleType")} />
        </>
      ) : (
        <>
          <Choices title="College" options={["all", ...colleges.map(row => row.id)]} labels={{ all: "All colleges", ...Object.fromEntries(colleges.map(row => [row.id, row.name])) }}
            value={draft.college} onChange={pick("college")} />
          {sameCollege && <Choices title="Branch" options={filters?.branches ?? []} value={draft.branch} onChange={pick("branch")} />}
          {sameCollege && <Choices title="Semester" options={(filters?.semesters ?? []).map(String)} value={draft.semester} onChange={pick("semester")} />}
          <Choices title="Kind" options={Object.keys(materialTypes)} labels={materialTypes as Record<string, string>} value={draft.materialType} onChange={pick("materialType")} />
        </>
      )}
      <Button title="Show results" onPress={() => onApply(draft)} />
      <Button title="Reset" quiet onPress={() => onApply({ ...emptyCampus(draft.scope), q: applied.q })} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  header: { ...column, gap: space.lg, paddingVertical: space.lg },
  chips: { flexDirection: "row", gap: space.sm },
  search: { flexDirection: "row", alignItems: "center", paddingRight: space.xs, borderRadius: radius.control, borderCurve: "continuous", backgroundColor: colors.sunken },
  input: { flex: 1, minHeight: 50, paddingHorizontal: 14, fontSize: 16, color: colors.ink },
  filters: { gap: space.xl },
  footer: { alignSelf: "center", paddingVertical: space.xl },
});
