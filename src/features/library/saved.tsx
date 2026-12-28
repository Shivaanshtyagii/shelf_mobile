import { FlashList } from "@shopify/flash-list";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { ActivityIndicator, RefreshControl, StyleSheet, View } from "react-native";
import { SignInNotice } from "@/features/account/members-only";
import { Cover, coverHeight } from "@/features/discovery/cover";
import { message } from "@/lib/errors";
import { useSignedIn } from "@/lib/session";
import { Button, ColumnDivider } from "@/ui/controls";
import { Notice, Skeleton } from "@/ui/feedback";
import { RowLink } from "@/ui/row-link";
import { usePullToRefresh } from "@/ui/pull-to-refresh";
import { useTabInsets } from "@/ui/tab-insets";
import { Text } from "@/ui/text";
import { colors, column, space } from "@/ui/theme";
import { savedFeed, savedRows } from "./saved-notes";

export function Saved() {
  const router = useRouter();
  const signedIn = useSignedIn();
  const { paddingTop } = useTabInsets();
  const saved = useInfiniteQuery({ ...savedFeed, enabled: signedIn });
  const pull = usePullToRefresh(saved.refetch);

  return (
    <FlashList style={styles.screen} data={signedIn ? savedRows(saved.data) : []} keyExtractor={note => note.id}
      contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingTop, paddingBottom: space.xxl }}
      renderItem={({ item }) => (
        <RowLink href={`/notes/${item.id}`} style={styles.row}>
          <Cover note={{ id: item.id, title: item.title, scope: item.scope ?? "EXPLORE", publishedAt: item.published_at }} width={52} />
          <Text variant="item" numberOfLines={3} style={styles.title}>{item.title}</Text>
        </RowLink>
      )}
      ItemSeparatorComponent={ColumnDivider}
      onEndReached={() => { if (saved.hasNextPage && !saved.isFetching) void saved.fetchNextPage(); }}
      refreshControl={signedIn ? <RefreshControl {...pull} progressViewOffset={paddingTop} /> : undefined}
      ListHeaderComponent={<Text variant="title" accessibilityRole="header" style={styles.heading}>Saved</Text>}
      ListEmptyComponent={
        !signedIn ? <SignInNotice title="Keep notes for later">Sign in and your bookmarks from the web show up here too.</SignInNotice>
          : saved.isPending ? <>{[0, 1, 2].map(row => <View key={row} style={styles.row}><Skeleton width={52} height={coverHeight(52)} /><Skeleton width="60%" height={17} /></View>)}</>
          : saved.isError ? <Notice title="Your saved notes didn’t load" action="Try again" onAction={() => void saved.refetch()}>{message(saved.error)}</Notice>
          : <Notice title="Nothing saved yet" mood="sleep" action="Find notes" onAction={() => router.navigate("/")}>Tap the bookmark on a note to keep it here.</Notice>
      }
      ListFooterComponent={!signedIn ? null
        : saved.isFetchNextPageError ? (
          <View style={styles.footer}>
            <Text variant="meta">The rest of your saved notes didn’t load.</Text>
            <Button title="Load more" quiet onPress={() => void saved.fetchNextPage()} />
          </View>
        )
        : saved.isFetchingNextPage ? <ActivityIndicator color={colors.shelf} accessibilityLabel="Loading more saved notes" style={styles.footer} /> : null} />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  heading: { ...column, paddingVertical: space.lg },
  row: { ...column, flexDirection: "row", alignItems: "center", gap: space.lg, paddingVertical: space.md },
  title: { flex: 1 },
  footer: { alignSelf: "center", alignItems: "center", gap: space.md, paddingVertical: space.xl },
});
