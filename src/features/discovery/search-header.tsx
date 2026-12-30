import { Image } from "expo-image";
import { ScrollView, StyleSheet, View } from "react-native";
import type { ListingPage } from "@/features/listings/model";
import { MessagesButton } from "@/features/messages/messages-button";
import { Chip } from "@/ui/controls";
import { FilterBar, SearchBox } from "@/ui/filters";
import { gutter, space } from "@/ui/theme";
import { exploreGroups } from "./filters";
import { emptyQuery, examGroups, withFilter } from "./query";
import { useExploreQuery } from "./query-context";

export function SearchHeader({ published }: { published: ListingPage["exploreFilters"] }) {
  const [query, setQuery] = useExploreQuery();
  return (
    <View style={styles.header}>
      <View style={styles.top}>
        <Image source={require("../../../assets/shelfhub-logo.svg")} style={styles.logo} accessibilityLabel="ShelfHub" />
        <MessagesButton />
      </View>
      <View style={styles.search}><SearchBox value={query.q} label="Search notes" placeholder="Exam, subject, topic or title" onSearch={q => setQuery({ ...query, q })} /></View>
      <FilterBar applied={query} groups={draft => exploreGroups(draft, query, published)} cleared={{ ...emptyQuery, q: query.q }} onApply={setQuery} action="Show notes" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips}>
        {examGroups.map(group => (
          <Chip key={group} label={group} selected={query.examGroup === group}
            onPress={() => setQuery({ ...withFilter(query, "exam", ""), examGroup: query.examGroup === group ? "" : group })} />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: space.md, paddingTop: space.md, paddingBottom: space.sm },
  // The artwork has 7px of clear space on the left at this size, and the button 11px around its icon.
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: gutter - 7, paddingRight: gutter - 11 },
  logo: { width: 131, height: 40 },
  search: { marginHorizontal: gutter },
  chips: { gap: space.sm, paddingHorizontal: gutter },
});
