import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, TextInput, View } from "react-native";
import { Chip, IconButton } from "@/ui/controls";
import { Icon } from "@/ui/icon";
import { colors, gutter, inputTint, radius, space } from "@/ui/theme";
import { appliedFilters, examGroups, withFilter } from "./query";
import { useExploreQuery } from "./query-context";

export function SearchHeader() {
  const router = useRouter();
  const [query, setQuery] = useExploreQuery();
  const [text, setText] = useState(query.q);
  const applied = appliedFilters(query);

  return (
    <View style={styles.header}>
      <Image source={require("../../../assets/shelfhub-logo.svg")} style={styles.logo} accessibilityLabel="ShelfHub" />
      <View style={styles.search}>
        <Icon name="search" size={20} color={colors.muted} />
        {/* Searches on submit, as on the web, so typing does not wake the database for every letter. */}
        <TextInput {...inputTint} value={text} onChangeText={setText} onSubmitEditing={() => setQuery({ ...query, q: text.trim() })}
          placeholder="Exam, subject, topic or title" placeholderTextColor={colors.muted} accessibilityLabel="Search notes"
          returnKeyType="search" autoCorrect={false} maxLength={120} style={styles.input} />
        {text !== "" && (
          <IconButton name="close" label="Clear search" color={colors.muted} onPress={() => { setText(""); setQuery({ ...query, q: "" }); }} />
        )}
        <IconButton name="filters" label={applied.length ? `Filters, ${applied.length} on` : "Filters"} selected={applied.length > 0}
          color={applied.length ? colors.leaf : colors.ink} onPress={() => router.push("/filters")} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips}>
        {applied.map(({ key, label }) => (
          <Chip key={key} label={label} selected removable onPress={() => setQuery(withFilter(query, key, ""))} />
        ))}
        {examGroups.map(group => (
          <Chip key={group} label={group} selected={query.examGroup === group}
            onPress={() => setQuery({ ...withFilter(query, "exam", ""), examGroup: query.examGroup === group ? "" : group })} />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: space.lg, paddingTop: space.md, paddingBottom: space.sm },
  // The artwork has 7px of clear space on the left at this size.
  logo: { width: 131, height: 40, marginLeft: gutter - 7 },
  search: {
    flexDirection: "row", alignItems: "center", marginHorizontal: gutter, paddingLeft: 14, paddingRight: space.xs,
    borderRadius: radius.control, borderCurve: "continuous", backgroundColor: colors.sunken,
  },
  input: { flex: 1, minHeight: 50, paddingHorizontal: 10, fontSize: 16, color: colors.ink },
  chips: { gap: space.sm, paddingHorizontal: gutter },
});
