import { Stack, useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, Share, StyleSheet, View } from "react-native";
import { useMember, useMemberAction } from "@/features/account/session";
import { noteRating } from "@/features/discovery/data";
import { useToggleSaved } from "@/features/library/bookmark";
import { itemConditions } from "@/features/listings/model";
import { RateForm, Reviews } from "@/features/ratings/rate";
import { webUrl } from "@/lib/config";
import { count, price } from "@/lib/format";
import { keysOf } from "@/lib/keys-of";
import { Avatar } from "@/ui/avatar";
import { Button, Chip, Divider, IconButton } from "@/ui/controls";
import { Notice } from "@/ui/feedback";
import { Field } from "@/ui/field";
import { Loading, Page } from "@/ui/page";
import { RowLink } from "@/ui/row-link";
import { Text } from "@/ui/text";
import { colors, space } from "@/ui/theme";
import { useProfile, type ProfileNote } from "./data";
import { useToggleFollow } from "./follow";
import { batch, findNotes, noFilter, noteFacts, noteSorts, subjectsOf, type NoteFilter } from "./notes";

/** `id` may also be a username. Changes always use the id that came with the profile. */
export function MemberProfile({ id }: { id: string }) {
  const router = useRouter();
  const asMember = useMemberAction();
  const viewer = useMember().data?.id;
  const profile = useProfile(id);
  const toggleFollow = useToggleFollow();

  const person = profile.data;
  if (!person) return <Page><Loading query={profile} title="This profile didn’t open" /></Page>;
  const own = viewer === person.id;
  const rating = noteRating(person.ratings.distribution);
  const openMessages = () => router.push(`/messages/${person.id}`);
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
          <Button title={person.following ? "Following" : "Follow"} quiet={person.following} onPress={() => toggleFollow(person.id, person.following)} />
          {(person.canMessage || !person.signedIn) && <Button title="Message" quiet onPress={() => asMember(openMessages)} />}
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
      {person.notes.length > 0 && <Notes notes={person.notes} />}
      {person.marketplace.length > 0 && (
        <View>
          <Text variant="heading" accessibilityRole="header">On campus</Text>
          {person.marketplace.map(item => (
            <View key={item.id} style={styles.row}>
              <Text variant="item">{item.title}</Text>
              <Text variant="meta">{[price(item.price_minor), item.item_condition && itemConditions[item.item_condition], item.pickup_location].filter(Boolean).join(", ")}</Text>
              {person.canMessage && !own && <View style={styles.start}><Chip label="Message seller" accessibilityLabel={`Message seller about ${item.title}`} onPress={openMessages} /></View>}
            </View>
          ))}
        </View>
      )}
      <View style={styles.section}>
        <Text variant="heading" accessibilityRole="header">Ratings</Text>
        <Text variant="meta">{rating ? `${rating.average} out of 5 from ${count(rating.votes, "review")}` : "No ratings yet"}</Text>
        <Reviews reviews={person.ratings.reviews} />
        {/* The same profile can be open under its id and its username, so both are refreshed. */}
        {person.signedIn && !own && <RateForm path={`/members/${person.id}/rating`} queryKey={["members"]} mine={person.ratings.myReview[0]} />}
      </View>
    </Page>
  );
}

function Notes({ notes }: { notes: ProfileNote[] }) {
  const toggleSaved = useToggleSaved();
  const [filter, setFilter] = useState(noFilter);
  const [shown, setShown] = useState(batch);
  const subjects = subjectsOf(notes);
  const found = findNotes(notes, filter);

  function change(changes: Partial<NoteFilter>) {
    setFilter({ ...filter, ...changes });
    setShown(batch);
  }

  return (
    <View style={styles.section}>
      <Text variant="heading" accessibilityRole="header">Notes</Text>
      {notes.length > 1 && (
        <>
          <Field label="Search these notes" placeholder="Title or subject" value={filter.search} onChangeText={search => change({ search })} maxLength={120} returnKeyType="search" />
          {subjects.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips}>
              {["", ...subjects].map(subject => <Chip key={subject} label={subject || "All subjects"} selected={filter.subject === subject} onPress={() => change({ subject })} />)}
            </ScrollView>
          )}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips}>
            {keysOf(noteSorts).map(sort => <Chip key={sort} label={noteSorts[sort]} selected={filter.sort === sort} onPress={() => change({ sort })} />)}
          </ScrollView>
        </>
      )}
      {found.length === 0 ? <Notice title="No notes match" action="Clear filters" onAction={() => change(noFilter)}>Try another word or subject.</Notice> : (
        <View>
          {found.slice(0, shown).map((note, index) => (
            <View key={note.id}>
              {index > 0 && <Divider />}
              <View style={styles.note}>
                <RowLink href={`/notes/${note.id}`} push style={styles.noteLink}>
                  <Text variant="item">{note.title}</Text>
                  <Text variant="meta">{noteFacts(note)}</Text>
                </RowLink>
                <IconButton name="bookmark" label={`${note.saved ? "Remove from saved" : "Save"}: ${note.title}`} selected={note.saved ?? false} filled={note.saved}
                  color={note.saved ? colors.leaf : colors.ink} onPress={() => toggleSaved(note.id, note.saved ?? false)} />
              </View>
            </View>
          ))}
        </View>
      )}
      {found.length > shown && <Button title={`Show ${Math.min(batch, found.length - shown)} more`} quiet onPress={() => setShown(shown + batch)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  person: { flexDirection: "row", alignItems: "center", gap: space.lg },
  name: { flex: 1 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
  section: { gap: space.md },
  chips: { gap: space.sm },
  start: { alignSelf: "flex-start", paddingTop: space.sm },
  row: { gap: 2, paddingVertical: space.md },
  note: { flexDirection: "row", alignItems: "center", gap: space.sm },
  noteLink: { flex: 1, gap: 2, paddingVertical: space.md },
});
