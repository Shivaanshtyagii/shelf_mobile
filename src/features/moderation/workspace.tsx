import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useState } from "react";
import { FlatList, RefreshControl, StyleSheet, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MembersOnly } from "@/features/account/members-only";
import { useMember } from "@/features/account/session";
import { listingFacts } from "@/features/listings/listing-details";
import { scopeLabels, type Listing } from "@/features/listings/model";
import { PickupPlace } from "@/features/pickup/pickup-map";
import { api, privateLink } from "@/lib/api";
import { message } from "@/lib/errors";
import { relative } from "@/lib/format";
import { attachedPhotos, attachmentFile, drawnPage } from "@/lib/note-files";
import { canDrawPdf } from "@/lib/pdf";
import { useSignedIn } from "@/lib/session";
import { Button, Chip, Divider } from "@/ui/controls";
import { Notice, Skeleton } from "@/ui/feedback";
import { PhotoStrip } from "@/ui/gallery";
import { Loading, Page } from "@/ui/page";
import { PdfScreen } from "@/ui/pdf-screen";
import { usePullToRefresh } from "@/ui/pull-to-refresh";
import { Text } from "@/ui/text";
import { colors, column, radius, space } from "@/ui/theme";
import { checkOf, reportedPhotos, statusLabel, type Appeal, type CollegeRequest, type Decision, type PendingPhoto, type Queue, type Report } from "./data";
import { DecisionForm, queueKey } from "./decision-form";

/** The server lists the oldest hundred of each kind. More appear as these are decided. */
const serverLimit = 100;
const pageSize = 10;

type Work =
  | { kind: "listings"; id: string; row: Listing } | { kind: "photos"; id: string; row: PendingPhoto }
  | { kind: "reports"; id: string; row: Report } | { kind: "appeals"; id: string; row: Appeal } | { kind: "colleges"; id: string; row: CollegeRequest };
type Kind = Work["kind"];
const kinds: Record<Kind, { label: string; empty: string }> = {
  listings: { label: "Listings", empty: "No listings are waiting." },
  photos: { label: "Profile photos", empty: "No profile photos are waiting." },
  reports: { label: "Reports", empty: "No open reports." },
  appeals: { label: "Appeals", empty: "No open appeals." },
  colleges: { label: "Colleges", empty: "No college requests are waiting." },
};

/** For moderators only. The server checks the role on every request, and this screen only avoids asking in vain. */
export function Moderation() {
  return <MembersOnly title="Moderation" reason="Sign in with a moderator account."><ForModerators /></MembersOnly>;
}

function ForModerators() {
  const router = useRouter();
  const member = useMember();
  if (!member.data) return <Page title="Moderation"><Loading query={member} title="Your account didn’t load" /></Page>;
  if (member.data.role !== "MODERATOR") {
    return <Page><Notice title="This is for moderators" action="Find notes" onAction={() => router.replace("/")}>Your account doesn’t review content.</Notice></Page>;
  }
  return <Workspace />;
}

function Workspace() {
  const headerHeight = useHeaderHeight();
  const { bottom } = useSafeAreaInsets();
  const signedIn = useSignedIn();
  const [kind, setKind] = useState<Kind>("listings");
  const [shown, setShown] = useState(pageSize);
  const queue = useQuery({ queryKey: [...queueKey, "queue"], enabled: signedIn, staleTime: 30_000, queryFn: ({ signal }) => api<Queue>("/moderation/queue", { signal }) });
  const photos = useQuery({ queryKey: [...queueKey, "photos"], enabled: signedIn, staleTime: 30_000, queryFn: ({ signal }) => api<PendingPhoto[]>("/moderation/photos", { signal }) });
  const colleges = useQuery({ queryKey: [...queueKey, "colleges"], enabled: signedIn, staleTime: 30_000, queryFn: ({ signal }) => api<CollegeRequest[]>("/institutions/review", { signal }) });
  const [visit, setVisit] = useState(Date.now);
  const pull = usePullToRefresh(() => {
    setVisit(Date.now());
    return Promise.all([queue.refetch(), photos.refetch(), colleges.refetch()]);
  });

  const work: Record<Kind, Work[] | undefined> = {
    listings: queue.data?.listings.map(row => ({ kind: "listings", id: row.id + row.revision, row })),
    photos: photos.data?.map(row => ({ kind: "photos", id: row.asset_id, row })),
    reports: queue.data?.reports.map(row => ({ kind: "reports", id: row.id, row })),
    appeals: queue.data?.appeals.map(row => ({ kind: "appeals", id: row.id, row })),
    colleges: colleges.data?.map(row => ({ kind: "colleges", id: row.id, row })),
  };
  const query = kind === "photos" ? photos : kind === "colleges" ? colleges : queue;
  const rows = work[kind] ?? [];
  const label = (name: Kind) => {
    const total = work[name]?.length;
    return total === undefined ? kinds[name].label : `${kinds[name].label} (${total}${total >= serverLimit ? "+" : ""})`;
  };

  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={headerHeight} style={styles.screen}>
      <FlatList data={rows.slice(0, shown)} keyExtractor={item => item.id} keyboardShouldPersistTaps="handled" ItemSeparatorComponent={Divider} removeClippedSubviews={false}
        contentContainerStyle={[column, { paddingBottom: bottom + space.xxl }]} refreshControl={<RefreshControl {...pull} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text variant="title" accessibilityRole="header">Moderation</Text>
            <View style={styles.chips}>
              {(Object.keys(kinds) as Kind[]).map(name => <Chip key={name} label={label(name)} selected={kind === name} onPress={() => { setKind(name); setShown(pageSize); }} />)}
            </View>
            {rows.length >= serverLimit && <Text variant="meta">These are the oldest {serverLimit}. More appear as you decide.</Text>}
            {query.isRefetchError && <Text variant="meta">{message(query.error)}</Text>}
          </View>
        }
        ListEmptyComponent={query.isPending || query.isLoadingError ? <Loading query={query} title="The queue didn’t load" /> : <Notice title={kinds[kind].empty} mood="sleep">Pull down to look again.</Notice>}
        ListFooterComponent={rows.length > shown ? <Button title={`Show ${Math.min(pageSize, rows.length - shown)} more`} quiet onPress={() => setShown(shown + pageSize)} /> : undefined}
        renderItem={({ item }) => <View style={styles.card}><Card item={item} queue={queue.data} visit={visit} /></View>} />
    </KeyboardAvoidingView>
  );
}

function Card({ item, queue, visit }: { item: Work; queue?: Queue; visit: number }) {
  switch (item.kind) {
    case "listings": return <ListingReview listing={item.row} queue={queue} />;
    case "photos": return <PhotoReview photo={item.row} />;
    case "reports": return <ReportReview report={item.row} visit={visit} />;
    case "appeals": return <AppealReview appeal={item.row} />;
    case "colleges": return <CollegeReview request={item.row} />;
  }
}

const review = { accept: "Approve", reject: "Reject" };
const accepted = (choice: string, reason: string) => ({ accepted: choice === "accept", reason });

function ListingReview({ listing, queue }: { listing: Listing; queue?: Queue }) {
  const [reading, setReading] = useState(false);
  const [history, setHistory] = useState(false);
  const check = queue && checkOf(queue, listing.id);
  const physical = listing.scope === "CAMPUS_MARKETPLACE";
  const wholePdf = { key: `${listing.id}-${listing.revision}`, load: () => attachmentFile(listing) };
  return (
    <>
      <View>
        <Text variant="heading">{listing.title}</Text>
        <Text variant="meta">{scopeLabels[listing.scope]}{check ? `, ${check.status.toLowerCase()}` : ""}</Text>
      </View>
      <Text selectable>{listing.description}</Text>
      <View>{listingFacts(listing).map(([name, value]) => <Text key={name} variant="meta">{name}: {value}</Text>)}</View>
      {physical && listing.pickupLocation && <PickupPlace address={listing.pickupLocation} placeId={listing.pickupPlaceId} />}
      {check && (
        <View style={styles.check}>
          <Text variant="meta">Why it’s here: {check.reasons.join(", ") || "waiting for the automatic check"}</Text>
          {!physical && <Text variant="meta">Pages checked: {check.sampled.join(", ") || "none yet"}. Flagged: {check.flagged.join(", ") || "none"}.</Text>}
          {check.snippet && <Text variant="meta" selectable>“{check.snippet}”</Text>}
        </View>
      )}
      {!listing.assetId ? <Text variant="meta">Nothing is attached.</Text> : physical ? <PhotoStrip photos={attachedPhotos(listing)} title={listing.title} width={160} /> : (
        <>
          {canDrawPdf && !!check?.pages.length && (
            <PhotoStrip title={`${listing.title}, checked page`} width={110} sheets
              photos={check.pages.map(page => ({ key: `${wholePdf.key}-page-${page}`, load: async () => drawnPage(await wholePdf.load(), `${wholePdf.key}-page-${page}`, page) }))} />
          )}
          <View style={styles.start}><Button title="Open the PDF" quiet onPress={() => setReading(true)} /></View>
        </>
      )}
      {history ? <History listingId={listing.id} /> : <View style={styles.start}><Button title="Earlier decisions" quiet onPress={() => setHistory(true)} /></View>}
      <DecisionForm path={"/moderation/listings/" + listing.id} options={{ APPROVED: "Approve", REJECTED: "Reject" }} body={(outcome, reason) => ({ revision: listing.revision, outcome, reason })}
        reasonLabel="Reason, which the member can read" />
      {reading && <PdfScreen title={listing.title} file={wholePdf} onClose={() => setReading(false)} />}
    </>
  );
}

function History({ listingId }: { listingId: string }) {
  const history = useQuery({ queryKey: [...queueKey, "history", listingId], queryFn: ({ signal }) => api<Decision[]>(`/moderation/listings/${listingId}/history`, { signal }) });
  if (history.isPending) return <Skeleton width="70%" height={15} />;
  if (history.isError) return <Text variant="meta">{message(history.error)}</Text>;
  if (!history.data.length) return <Text variant="meta">No earlier decisions.</Text>;
  return <View style={styles.check}>{history.data.map(row => <Text key={row.id} variant="meta">{statusLabel(row.outcome)}, {relative(row.createdAt).toLowerCase()}: {row.reason}</Text>)}</View>;
}

function PhotoReview({ photo }: { photo: PendingPhoto }) {
  const path = "/moderation/photos/" + photo.asset_id;
  return (
    <>
      <View>
        <Text variant="heading">Profile photo</Text>
        <Text variant="meta">{statusLabel(photo.moderation_status)}. {photo.flag_reason || "Waiting for the automatic check"}</Text>
      </View>
      {/* The signed link stays in memory. A photo that may be refused is never kept on this phone. */}
      <PhotoStrip photos={[{ key: "review-" + photo.asset_id, load: signal => privateLink(path + "/preview", signal) }]} title="Profile photo" width={180} />
      <DecisionForm path={path} options={review} body={accepted} />
    </>
  );
}

function ReportReview({ report, visit }: { report: Report; visit: number }) {
  const router = useRouter();
  const [removing, setRemoving] = useState(false);
  const item = report.listingScope === "CAMPUS_MARKETPLACE" ? reportedPhotos(report, visit) : undefined;
  // An older API leaves the scope out. Null means that there is no listing any more.
  const gone = report.listingScope === null;
  return (
    <>
      <View>
        <Text variant="heading">{report.listingTitle ?? "Report"}</Text>
        <Text variant="meta">{[report.listingScope && scopeLabels[report.listingScope], report.createdAt && "reported " + relative(report.createdAt).replace(/^(\d.*)$/, "$1 ago").toLowerCase()].filter(Boolean).join(", ")}</Text>
      </View>
      <Text selectable>{report.reason}</Text>
      {gone ? <Text variant="meta">This listing no longer exists.</Text> : item ? (
        <>
          <PhotoStrip photos={item.photos} title={report.listingTitle ?? "Item"} width={160} />
          {!item.complete && <Text variant="meta">Only the cover can be shown here. The item may have more photos that you haven’t seen, so check them before you decide on a report about a photo.</Text>}
        </>
      ) : <View style={styles.start}><Button title="Open the note" quiet onPress={() => router.push(`/notes/${report.listingId}`)} /></View>}
      <DecisionForm path={"/moderation/reports/" + report.id} options={{ accept: "Resolve", reject: "Dismiss" }} body={accepted} reasonLabel="Answer, which the reporter can read" />
      {gone ? null : removing ? (
        <DecisionForm path={`/moderation/listings/${report.listingId}/takedown`} options={{ takedown: "Take it down" }} body={(_choice, reason) => ({ reason })}
          reasonLabel="Reason, which the member can read" warning="It leaves discovery at once, and its files are removed. The report stays open until you answer it above." />
      ) : <View style={styles.start}><Button title="Take down the listing" icon="flag" quiet onPress={() => setRemoving(true)} /></View>}
    </>
  );
}

function AppealReview({ appeal }: { appeal: Appeal }) {
  return (
    <>
      <View>
        <Text variant="heading">Appeal of decision {appeal.decisionId}</Text>
        {appeal.createdAt && <Text variant="meta">Sent {relative(appeal.createdAt).replace(/^(\d.*)$/, "$1 ago").toLowerCase()}</Text>}
      </View>
      <Text selectable>{appeal.reason}</Text>
      <DecisionForm path={"/moderation/appeals/" + appeal.id} options={{ accept: "Uphold the appeal", reject: "Dismiss" }} body={accepted} reasonLabel="Answer, which the member can read"
        warning="Upholding records the answer. The member then shares the listing again." />
    </>
  );
}

function CollegeReview({ request }: { request: CollegeRequest }) {
  const value = { INSTITUTION: "Official email domain", COURSE: "Official course code", AFFILIATION: undefined }[request.kind];
  return (
    <>
      <View>
        <Text variant="heading">{request.name ?? statusLabel(request.kind)}</Text>
        <Text variant="meta">{statusLabel(request.kind)}</Text>
        {request.institutionId && <Text variant="meta" selectable>College {request.institutionId}</Text>}
      </View>
      {request.detail && <Text selectable>{request.detail}</Text>}
      <CollegeDecision request={request} value={value} />
    </>
  );
}

function CollegeDecision({ request, value }: { request: CollegeRequest; value?: string }) {
  return (
    <DecisionForm path={"/institutions/review/" + request.id} options={review} needsReason={false} reasonLabel={value ?? null} maxLength={request.kind === "COURSE" ? 30 : 253}
      body={(choice, verifiedValue) => ({ approved: choice === "accept", verifiedValue })} />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  header: { gap: space.lg, paddingVertical: space.lg },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  card: { gap: space.md, paddingVertical: space.xl },
  check: { gap: space.xs, padding: space.md, borderRadius: radius.control, borderCurve: "continuous", backgroundColor: colors.sunken },
  start: { alignSelf: "flex-start" },
});
