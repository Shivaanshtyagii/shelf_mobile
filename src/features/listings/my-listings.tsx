import { FlashList } from "@shopify/flash-list";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, RefreshControl, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MembersOnly } from "@/features/account/members-only";
import { Cover } from "@/features/discovery/cover";
import { message } from "@/lib/errors";
import { count, price } from "@/lib/format";
import { keysOf } from "@/lib/keys-of";
import { Button, Chip, Divider } from "@/ui/controls";
import { Notice } from "@/ui/feedback";
import { FilterBar, SearchBox, Segments } from "@/ui/filters";
import { Loading } from "@/ui/page";
import { usePullToRefresh } from "@/ui/pull-to-refresh";
import { Text } from "@/ui/text";
import { colors, column, space } from "@/ui/theme";
import { useCloseListing, useCounts, useDeleteListing, useMyListings, usePublishDraft } from "./data";
import { ListingDetails } from "./listing-details";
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
  const [title, setTitle] = useState("");
  const [scope, setScope] = useState<Scope | "">("");
  const [since, setSince] = useState(() => Date.now());
  const counts = useCounts();
  const listings = useMyListings({ drafts, title, scope, since });
  const remove = useDeleteListing();
  const publish = usePublishDraft();
  const close = useCloseListing();
  const [open, setOpen] = useState<string[]>([]);
  const changing = remove.isPending || publish.isPending || close.isPending;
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

  function confirmClose(listing: Listing) {
    Alert.alert(`Close “${listing.title}”?`, "It leaves the marketplace and its photos are removed. This can’t be undone.", [
      { text: "Keep it", style: "cancel" },
      { text: "Close", style: "destructive", onPress: () => close.mutate(listing.id) },
    ]);
  }

  const label = (name: string, value?: number) => value === undefined ? name : `${name} (${value})`;
  return (
    <FlashList style={styles.screen} data={listings.data ?? []} extraData={[open, changing]} keyExtractor={listing => listing.id} keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingBottom: bottom + space.xxl }} ItemSeparatorComponent={Divider}
      onEndReached={() => { if (listings.hasNextPage && !listings.isFetching) void listings.fetchNextPage(); }}
      refreshControl={<RefreshControl {...pull} />}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text variant="title" accessibilityRole="header">My listings</Text>
          <Button title="Create a listing" onPress={() => router.dismissTo("/create")} />
          {counts.data && <Text variant="meta">{count(counts.data.views, "view")} on your notes, {count(counts.data.followers, "follower")}</Text>}
          <Segments options={{ shared: label("Shared", counts.data && counts.data.published + counts.data.pending), drafts: label("Drafts", counts.data?.drafts) }}
            value={drafts ? "drafts" : "shared"} onChange={value => setDrafts(value === "drafts")} />
          <SearchBox value={title} label="Search my listings" placeholder="Search by title" onSearch={setTitle} />
          <FilterBar<Scope | ""> bleed applied={scope} cleared="" onApply={value => setScope(value)} action="Show listings"
            groups={draft => [{ pill: "Shared in", title: "Shared in", options: keysOf(scopeLabels), labels: scopeLabels, value: draft, pick: value => value as Scope | "" }]} />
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
        <View style={styles.listing}>
        <View style={styles.row}>
          <Cover note={{ ...item, unpublished: item.status !== "APPROVED" }} width={52} />
          <View style={styles.text}>
            <Text variant="item" numberOfLines={2}>{item.title}</Text>
            <Text variant="meta">{[statusText(item), scopeLabels[item.scope], price(item.priceMinor)].join(", ")}</Text>
            {item.scope === "CAMPUS_MARKETPLACE" && <Text variant="meta" numberOfLines={1}>Pickup at {item.pickupLocation || "no address yet"}</Text>}
            <View style={styles.chips}>
              <Chip label={open.includes(item.id) ? "Less" : "Details"} selected={open.includes(item.id)} onPress={() => setOpen(open.includes(item.id) ? open.filter(id => id !== item.id) : [...open, item.id])} />
              {item.status === "APPROVED" && item.scope !== "CAMPUS_MARKETPLACE" && <Chip label="Open" onPress={() => router.push(`/notes/${item.id}`)} />}
              {["APPROVED", "DRAFT", "REJECTED"].includes(item.status ?? "DRAFT") && <Chip label={item.status === "APPROVED" ? "Edit" : "Finish"} onPress={() => router.push(`/upload?id=${item.id}`)} />}
              {item.status === "DRAFT" && item.assetId && <Chip label="Publish" onPress={() => { if (!changing) publish.mutate(item); }} />}
              {item.status === "APPROVED" && item.scope === "CAMPUS_MARKETPLACE" && <Chip label="Close" settled onPress={() => { if (!changing) confirmClose(item); }} />}
              <Chip label="Delete" settled onPress={() => { if (!changing) confirmDelete(item); }} />
            </View>
          </View>
        </View>
        {open.includes(item.id) && <ListingDetails key={item.id + item.revision + item.status} listing={item} />}
        </View>
      )} />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  header: { ...column, gap: space.lg, paddingVertical: space.lg },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  listing: { ...column, gap: space.lg, paddingVertical: space.lg },
  row: { flexDirection: "row", gap: space.lg },
  text: { flex: 1, gap: space.sm },
});
