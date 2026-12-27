import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { exams } from "@/features/listings/exams";
import { keysOf } from "@/lib/keys-of";
import { Button } from "@/ui/controls";
import { Choices } from "@/ui/field";
import { colors, gutter, space } from "@/ui/theme";
import { useExplore } from "./data";
import { emptyQuery, sorts, withFilter, type ExploreQuery } from "./query";
import { useExploreQuery } from "./query-context";

/** Edits a draft and applies it once, so choosing three filters costs one request. */
export function FilterSheet() {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const [query, setQuery] = useExploreQuery();
  const [draft, setDraft] = useState<ExploreQuery>(query);
  const published = useExplore(query).data?.pages[0]?.exploreFilters;

  // The server lists what is published for the applied exam. For a newly picked one, use the shared catalogue.
  const subjects = draft.exam === query.exam && published ? published.subjects : Object.keys(exams[draft.exam] ?? {});
  const topics = draft.exam === query.exam && draft.subject === query.subject && published ? published.topics : exams[draft.exam]?.[draft.subject] ?? [];

  function apply(next: ExploreQuery) {
    setQuery(next);
    router.back();
  }

  return (
    <View style={styles.sheet}>
      <ScrollView contentContainerStyle={styles.content}>
        <Choices title="Sort by" required options={keysOf(sorts)} labels={sorts} value={draft.sort} onChange={sort => sort && setDraft({ ...draft, sort })} />
        <Choices title="Exam" options={published?.exams ?? Object.keys(exams)} value={draft.exam} onChange={exam => setDraft(withFilter(draft, "exam", exam))} />
        <Choices key={draft.exam} title="Subject" options={subjects} value={draft.subject} onChange={subject => setDraft(withFilter(draft, "subject", subject))} />
        {draft.subject !== "" && (
          <Choices key={draft.exam + draft.subject} title="Topic" options={topics} value={draft.topic} onChange={topic => setDraft(withFilter(draft, "topic", topic))} />
        )}
      </ScrollView>
      <View style={[styles.actions, { paddingBottom: bottom + space.md }]}>
        <Button title="Reset" quiet onPress={() => apply({ ...emptyQuery, q: query.q })} />
        <View style={styles.apply}><Button title="Show notes" onPress={() => apply(draft)} /></View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: colors.paper },
  content: { gap: space.xxl, padding: gutter, paddingTop: space.xxl },
  actions: {
    flexDirection: "row", gap: space.md, paddingHorizontal: gutter, paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line, backgroundColor: colors.paper,
  },
  apply: { flex: 1 },
});
