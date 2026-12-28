import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemberAction } from "@/features/account/session";
import { StyleSheet, View } from "react-native";
import { materialTypes, type Card, type Listing } from "@/features/listings/model";
import { useToggleFollow } from "@/features/members/follow";
import { RateForm, Reviews } from "@/features/ratings/rate";
import { ApiError, Cancelled, message } from "@/lib/errors";
import { count, fileSize, price, relative } from "@/lib/format";
import { downloadedFile, printableFile } from "@/lib/note-files";
import { printPdf } from "@/lib/print-pdf";
import { sharePdf } from "@/lib/share-pdf";
import { Avatar } from "@/ui/avatar";
import { Button, Chip, Divider } from "@/ui/controls";
import { showToast, Skeleton } from "@/ui/feedback";
import { Icon } from "@/ui/icon";
import { RowLink } from "@/ui/row-link";
import { Text } from "@/ui/text";
import { colors, column, space } from "@/ui/theme";
import { authorFacts } from "./author-facts";
import { Cover, coverHeight } from "./cover";
import { noteRating, type NoteDetail } from "./data";

/** Everything above the comments. Paints from the feed's card first and fills in when the note arrives. */
export function NoteHeader({ card, detail }: { card?: Card; detail?: NoteDetail }) {
  const router = useRouter();
  const asMember = useMemberAction();
  const note = detail?.note ?? card;
  if (!note) return <NoteHeaderSkeleton />;

  const pages = detail?.file.pages ?? card?.metrics?.pages;
  const rating = detail && noteRating(detail.distribution);
  const kind = note.customMaterialType || (note.materialType && materialTypes[note.materialType]);
  const facts = [
    kind,
    pages && count(pages, "page"),
    detail?.file.bytes && fileSize(detail.file.bytes),
    detail?.activity.views != null && count(detail.activity.views, "view"),
    detail && count(detail.activity.downloads, "download"),
    note.publishedAt && "Shared " + relative(note.publishedAt).replace(/^(\d.*)$/, "$1 ago").toLowerCase(),
  ].filter(Boolean) as string[];

  return (
    <View>
      <View style={styles.stand}>
        <View style={styles.ledge} />
        <View style={[styles.column, styles.standing]}>
          <Cover note={note} width={coverWidth} />
          <View style={styles.facts}>{facts.map(fact => <Text key={fact} variant="meta">{fact}</Text>)}</View>
        </View>
      </View>

      <View style={[styles.column, styles.body]}>
        <View style={styles.heading}>
          <Text variant="label" color={colors.leaf}>{note.examName ? `${note.examName}, ${note.subject}` : note.subject}</Text>
          <Text variant="title" accessibilityRole="header">{note.title}</Text>
        </View>
        <Actions note={note} loaded={detail?.note} owned={detail?.owned ?? false} />
        <Uploader detail={detail} />
        {(note.description || note.topics?.length) ? (
          <View style={styles.section}>
            {note.description ? <Text selectable>{note.description}</Text> : null}
            {note.topics?.length ? <Text variant="meta">Covers {note.topics.join(", ")}</Text> : null}
          </View>
        ) : null}
        {detail && (rating || (detail.signedIn && !detail.owned)) && (
          <View style={styles.section}>
            {rating && (
              <View style={styles.rating} accessible accessibilityLabel={`Rated ${rating.average} out of 5 from ${count(rating.votes, "review")}`}>
                <Icon name="star" size={20} color={colors.star} filled />
                <Text variant="heading">{rating.average}</Text>
                <Text variant="meta">from {count(rating.votes, "review")}</Text>
              </View>
            )}
            <Reviews reviews={detail.reviews} />
            {detail.signedIn && !detail.owned && <RateForm path={`/notes/${note.id}/rating`} queryKey={["note", note.id]} mine={detail.myReview?.[0]} />}
          </View>
        )}
        {detail && !detail.owned && (
          <View style={styles.report}><Button title="Report this note" icon="flag" quiet onPress={() => asMember(() => router.push(`/report?id=${note.id}`))} /></View>
        )}
        {!!detail?.related.length && (
          <View style={styles.section}>
            <Text variant="heading" accessibilityRole="header">Read next</Text>
            <View>
              {detail.related.slice(0, 4).map((related, index) => (
                <View key={related.id}>
                  {index > 0 && <Divider />}
                  <RowLink href={`/notes/${related.id}`} push style={styles.related}><Text variant="item">{related.title}</Text></RowLink>
                </View>
              ))}
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

function Actions({ note, loaded, owned }: { note: Card; loaded?: Listing; owned: boolean }) {
  const router = useRouter();
  // The uploader reads their own paid note in full.
  const paid = note.priceMinor > 0 && !owned;
  const download = useMutation({
    mutationFn: async (listing: Listing) => sharePdf(await downloadedFile(listing, owned)),
    onError: error => showToast(error instanceof ApiError || error instanceof Cancelled ? message(error) : "The download didn’t finish. Check your connection and try again."),
  });
  const print = useMutation({
    mutationFn: async (listing: Listing) => printPdf(await printableFile(listing, owned)),
    onError: error => showToast(message(error)),
  });
  return (
    <View style={styles.actions}>
      <View style={styles.primary}>
        <Button title={paid ? "Read the free preview" : "Read note"} onPress={() => router.push(`/notes/${note.id}/read`)} />
      </View>
      {!paid && <Button title="Save PDF" icon="download" quiet busy={download.isPending} disabled={!loaded} onPress={() => loaded && download.mutate(loaded)} />}
      <Button title={paid ? "Print preview" : "Print"} icon="print" quiet busy={print.isPending} disabled={!loaded} onPress={() => loaded && print.mutate(loaded)} />
      {owned && <Button title="Edit" quiet onPress={() => router.push(`/upload?id=${note.id}`)} />}
      {/* Payments are on hold, so a paid note states its price and offers no checkout. */}
      {paid && <Text variant="meta" style={styles.paid}>{price(note.priceMinor)} for the full note. Buying isn’t available in the app yet.</Text>}
    </View>
  );
}

function Uploader({ detail }: { detail?: NoteDetail }) {
  const router = useRouter();
  const asMember = useMemberAction();
  const toggleFollow = useToggleFollow();
  if (!detail) {
    return (
      <View style={styles.uploader}>
        <Skeleton width={44} height={44} round={22} />
        <View style={styles.uploaderSkeleton}><Skeleton width={140} height={15} /><Skeleton width={96} height={12} /></View>
      </View>
    );
  }
  const { author, owned, note: { ownerId } } = detail;
  const facts = authorFacts(author);
  return (
    <View style={styles.section}>
      <RowLink href={`/members/${ownerId}`} push style={styles.uploader} accessibilityLabel={[author.display_name, "profile", ...facts].join(", ")}>
        <Avatar name={author.display_name} photo={author.photo} size={44} />
        <View style={styles.uploaderText}>
          <Text variant="label" numberOfLines={1}>{author.display_name}</Text>
          {facts.map(fact => <Text key={fact} variant="meta">{fact}</Text>)}
        </View>
      </RowLink>
      {!owned && (
        <View style={styles.contact}>
          <Chip label={author.following ? "Following" : "Follow"} settled={author.following} onPress={() => toggleFollow(ownerId, author.following)} />
          {/* The conversation itself says so when this member can't be messaged. */}
          <Chip label="Message" accessibilityLabel={`Message ${author.display_name}`} onPress={() => asMember(() => router.push(`/messages/${ownerId}`))} />
        </View>
      )}
    </View>
  );
}

function NoteHeaderSkeleton() {
  return (
    <View>
      <View style={styles.stand}>
        <View style={styles.ledge} />
        <View style={[styles.column, styles.standing]}><Skeleton width={coverWidth} height={coverHeight(coverWidth)} /></View>
      </View>
      <View style={[styles.column, styles.body]}>
        <View style={styles.uploaderSkeleton}>
          <Skeleton width="40%" height={14} /><Skeleton width="92%" height={24} /><Skeleton width="60%" height={24} />
        </View>
        <Skeleton width="100%" height={50} round={12} />
      </View>
    </View>
  );
}

const coverWidth = 148;
const ledgeHeight = 12;

const styles = StyleSheet.create({
  column,
  stand: { paddingTop: space.sm, paddingBottom: ledgeHeight },
  ledge: {
    position: "absolute", left: 0, right: 0, bottom: 0, height: ledgeHeight, backgroundColor: colors.shelf,
    boxShadow: "0 5px 10px rgba(30, 74, 58, 0.16)",
  },
  standing: { flexDirection: "row", alignItems: "flex-end", gap: space.xl },
  facts: { flex: 1, gap: 2, paddingBottom: space.md },
  body: { gap: space.xl, paddingTop: space.xl + space.xs },
  heading: { gap: space.xs },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
  primary: { flexGrow: 1 },
  paid: { width: "100%" },
  uploader: { flexDirection: "row", alignItems: "center", gap: space.md },
  contact: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  uploaderText: { flex: 1 },
  uploaderSkeleton: { gap: space.sm },
  section: { gap: space.md },
  report: { alignSelf: "flex-start" },
  rating: { flexDirection: "row", alignItems: "center", gap: space.sm },
  related: { paddingVertical: space.md },
});
