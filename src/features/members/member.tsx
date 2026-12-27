import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Stack, useRouter } from "expo-router";
import { Share, StyleSheet, View } from "react-native";
import { useMember, useMemberAction } from "@/features/account/session";
import { noteRating, type NoteDetail } from "@/features/discovery/data";
import { itemConditions } from "@/features/listings/model";
import { RateForm, Reviews } from "@/features/ratings/rate";
import { api } from "@/lib/api";
import { webUrl } from "@/lib/config";
import { message } from "@/lib/errors";
import { count, price } from "@/lib/format";
import { Avatar } from "@/ui/avatar";
import { Button, Divider, IconButton } from "@/ui/controls";
import { showToast } from "@/ui/feedback";
import { Loading, Page } from "@/ui/page";
import { RowLink } from "@/ui/row-link";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";

type Profile = {
  id: string; display_name: string; username: string; photo?: string | null; about: string | null; contact_email: string | null;
  college_name: string | null; course: string | null; specialisation: string | null; semester: number | null; study_year: number | null; graduation_year: number | null;
  campus_verified: boolean; following: boolean; followers: number; public_uploads: number; signedIn: boolean; canMessage: boolean;
  notes: { id: string; title: string; subject: string; price_minor: number; rating: number | null }[];
  marketplace: { id: string; title: string; item_condition: keyof typeof itemConditions | null; price_minor: number; pickup_location: string | null }[];
  ratings: Pick<NoteDetail, "distribution" | "reviews" | "myReview">;
};

/** `id` may also be a username. */
export function MemberProfile({ id }: { id: string }) {
  const router = useRouter();
  const client = useQueryClient();
  const asMember = useMemberAction();
  const viewer = useMember().data?.id;
  const key = ["members", id];
  const profile = useQuery({ queryKey: key, queryFn: ({ signal }) => api<Profile>("/members/" + id, { signal }) });
  const setFollowing = (following: boolean) => client.setQueryData<Profile>(key, data => data && data.following !== following
    ? { ...data, following, followers: Math.max(0, data.followers + (following ? 1 : -1)) } : data);
  const follow = useMutation({
    scope: { id: "follow" + id },
    mutationFn: (enabled: boolean) => api(`/members/${id}/follow?enabled=${enabled}`, { method: "PUT" }),
    onMutate: async enabled => { await client.cancelQueries({ queryKey: key }); setFollowing(enabled); },
    onSuccess: () => { for (const queryKey of [["note"], ["my-listings", "counts"]]) void client.invalidateQueries({ queryKey }); },
    onError: (error, enabled) => { setFollowing(!enabled); showToast(message(error)); },
  });

  const person = profile.data;
  if (!person) return <Page><Loading query={profile} title="This profile didn’t open" /></Page>;
  const own = viewer === person.id;
  const rating = noteRating(person.ratings.distribution);
  const studies = [
    person.course, person.specialisation, person.semester && `Semester ${person.semester}`,
    person.study_year && `Year ${person.study_year}`, person.graduation_year && `Class of ${person.graduation_year}`,
  ].filter(Boolean).join(", ");

  return (
    <Page>
      <Stack.Screen options={{ headerRight: () => (
        <IconButton name="share" label="Share profile" onPress={() => void Share.share({ message: `${person.display_name} on ShelfHub\n${webUrl}/members/${person.id}` })} />
      ) }} />
      <View style={styles.person}>
        <Avatar name={person.display_name} photo={person.photo} size={72} />
        <View style={styles.name}>
          <Text variant="title" accessibilityRole="header">{person.display_name}</Text>
          <Text variant="meta">@{person.username}</Text>
          <Text variant="meta">{count(person.public_uploads, "note")}, {count(person.followers, "follower")}</Text>
        </View>
      </View>
      {!own && (
        <View style={styles.actions}>
          <Button title={person.following ? "Following" : "Follow"} quiet={person.following} onPress={() => asMember(() => follow.mutate(!person.following))} />
          {(person.canMessage || !person.signedIn) && <Button title="Message" quiet onPress={() => asMember(() => router.push(`/messages/${person.id}`))} />}
        </View>
      )}
      {(person.college_name || studies || person.about || person.contact_email) && (
        <View style={styles.section}>
          {person.college_name && <Text variant="label">{person.college_name}{person.campus_verified ? ", verified student" : ""}</Text>}
          {studies !== "" && <Text variant="meta">{studies}</Text>}
          {person.about && <Text selectable>{person.about}</Text>}
          {person.contact_email && <Text variant="meta" selectable>{person.contact_email}</Text>}
        </View>
      )}
      {person.notes.length > 0 && (
        <View>
          <Text variant="heading" accessibilityRole="header">Notes</Text>
          {person.notes.map((note, index) => (
            <View key={note.id}>
              {index > 0 && <Divider />}
              <RowLink href={`/notes/${note.id}`} push style={styles.row}>
                <Text variant="item">{note.title}</Text>
                <Text variant="meta">{[note.subject, price(note.price_minor), note.rating != null && `${note.rating.toFixed(1)} stars`].filter(Boolean).join(", ")}</Text>
              </RowLink>
            </View>
          ))}
        </View>
      )}
      {person.marketplace.length > 0 && (
        <View>
          <Text variant="heading" accessibilityRole="header">On campus</Text>
          {person.marketplace.map(item => (
            <View key={item.id} style={styles.row}>
              <Text variant="item">{item.title}</Text>
              <Text variant="meta">{[price(item.price_minor), item.item_condition && itemConditions[item.item_condition], item.pickup_location].filter(Boolean).join(", ")}</Text>
            </View>
          ))}
        </View>
      )}
      <View style={styles.section}>
        <Text variant="heading" accessibilityRole="header">Ratings</Text>
        <Text variant="meta">{rating ? `${rating.average} out of 5 from ${count(rating.votes, "review")}` : "No ratings yet"}</Text>
        <Reviews reviews={person.ratings.reviews} />
        {person.signedIn && !own && <RateForm path={`/members/${person.id}/rating`} queryKey={key} mine={person.ratings.myReview[0]} />}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  person: { flexDirection: "row", alignItems: "center", gap: space.lg },
  name: { flex: 1 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
  section: { gap: space.md },
  row: { gap: 2, paddingVertical: space.md },
});
