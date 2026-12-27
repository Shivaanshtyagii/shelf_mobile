import { FlashList } from "@shopify/flash-list";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, RefreshControl, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MembersOnly } from "@/features/account/members-only";
import { Cover } from "@/features/discovery/cover";
import { message } from "@/lib/errors";
import { price } from "@/lib/format";
import { keysOf } from "@/lib/keys-of";
import { Button, Chip, Divider } from "@/ui/controls";
import { Notice } from "@/ui/feedback";
import { Choices, Field } from "@/ui/field";
import { Loading } from "@/ui/page";
import { usePullToRefresh } from "@/ui/pull-to-refresh";
import { Text } from "@/ui/text";
import { colors, column, space } from "@/ui/theme";
import { useCounts, useDeleteListing, useMyListings } from "./data";
import { scopeLabels, type Listing, type Scope } from "./model";

export function MyListings({ show }: { show?: string }) {
  return (
    <MembersOnly title="My listings" reason="Sign in to see what you’ve shared.">
      <Listings key={show} startWithDrafts={show === "drafts"} />
    </MembersOnly>
  );
}

function statusText({ status, scanInProgress }: Listing) {
  if (scanInProgress) return "Checking upload";
  return { DRAFT: "Draft", PENDING: "Under review", APPROVED: "Published", REJECTED: "Not approved", ARCHIVED: "Closed" }[status ?? "DRAFT"];
}

function Listings({ startWithDrafts }: { startWithDrafts: boolean }) {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const [drafts, setDrafts] = useState(startWithDrafts);
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [scope, setScope] = useState<Scope | "">("");
  const [since, setSince] = useState(() => Date.now());
  const counts = useCounts();
  const listings = useMyListings({ drafts, title, scope, since });
  const remove = useDeleteListing();
  useFocusEffect(useCallback(() => setSince(Date.now()), []));

  const pull = usePullToRefresh(() => {
    setSince(Date.now());
    return Promise.all([listings.refetch(), counts.refetch()]);
  });

  function confirmDelete(listing: Listing) {
    Alert.alert(`Delete “${listing.title}”?`, "This can’t be undone.", [
      { text: "Keep it", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => remove.mutate(listing.id) },
    ]);
  }

  const label = (name: string, value?: number) => value === undefined ? name : `${name} (${value})`;
  return (
    <FlashList style={styles.screen} data={listings.data ?? []} keyExtractor={listing => listing.id} keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingBottom: bottom + space.xxl }} ItemSeparatorComponent={Divider}
      onEndReached={() => { if (listings.hasNextPage && !listings.isFetching) void listings.fetchNextPage(); }}
      refreshControl={<RefreshControl {...pull} />}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text variant="title" accessibilityRole="header">My listings</Text>
          <Button title="Share notes" onPress={() => router.push("/upload")} />
          <View style={styles.chips}>
            <Chip label={label("Shared", counts.data && counts.data.published + counts.data.pending)} selected={!drafts} onPress={() => setDrafts(false)} />
            <Chip label={label("Drafts", counts.data?.drafts)} selected={drafts} onPress={() => setDrafts(true)} />
          </View>
          <Field label="Find by title" value={text} onChangeText={setText} maxLength={120} returnKeyType="search" onSubmitEditing={() => setTitle(text.trim())} onBlur={() => setTitle(text.trim())} />
          <Choices title="Shared in" options={keysOf(scopeLabels)} labels={scopeLabels} value={scope} onChange={setScope} />
        </View>
      }
      ListEmptyComponent={
        listings.isPending || listings.isLoadingError ? <View style={styles.header}><Loading query={listings} title="Your listings didn’t load" /></View>
          : title || scope ? <Notice title="Nothing matches">Try another title or place.</Notice>
          : drafts ? <Notice title="No drafts" mood="sleep">Anything you save before publishing waits here.</Notice>
          : <Notice title="Nothing shared yet">Your first notes will show up here.</Notice>
      }
      ListFooterComponent={listings.isFetchNextPageError ? <View style={styles.header}><Text>{message(listings.error)}</Text><Button title="Load more" quiet onPress={() => void listings.fetchNextPage()} /></View> : null}
      renderItem={({ item }) => (
        <View style={styles.row}>
          <Cover note={{ ...item, scope: item.status === "APPROVED" ? item.scope : "CAMPUS_MATERIALS" }} width={52} />
          <View style={styles.text}>
            <Text variant="item" numberOfLines={2}>{item.title}</Text>
            <Text variant="meta">{[statusText(item), scopeLabels[item.scope], price(item.priceMinor)].join(", ")}</Text>
            <View style={styles.chips}>
              {item.status === "APPROVED" && item.scope !== "CAMPUS_MARKETPLACE" && <Chip label="Open" onPress={() => router.push(`/notes/${item.id}`)} />}
              {item.status !== "PENDING" && <Chip label={item.status === "APPROVED" ? "Edit" : "Finish"} onPress={() => router.push(`/upload?id=${item.id}`)} />}
              <Chip label="Delete" settled onPress={() => confirmDelete(item)} />
            </View>
          </View>
        </View>
      )} />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  header: { ...column, gap: space.lg, paddingVertical: space.lg },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  row: { ...column, flexDirection: "row", gap: space.lg, paddingVertical: space.lg },
  text: { flex: 1, gap: space.sm },
});
