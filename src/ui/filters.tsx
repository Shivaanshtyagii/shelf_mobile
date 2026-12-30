import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, IconButton } from "./controls";
import { Choices } from "./field";
import { Icon } from "./icon";
import { PressableScale } from "./pressable-scale";
import { Text } from "./text";
import { colors, gutter, inputTint, radius, readingWidth, space } from "./theme";

/** One question in the filter sheet. Groups with the same `pill` open together from one button. */
export type FilterGroup<Q> = {
  pill: string; title: string; options: readonly string[]; labels?: Partial<Record<string, string>>;
  value: string;
  /** Set for a group that always has a value, such as the sort order. */
  initial?: string;
  pick: (value: string) => Q;
};

const isOn = (group: FilterGroup<unknown>) => group.value !== (group.initial ?? "");

/** The buttons above a list, in order. One that is on carries its choice as its label. */
export function filterPills(groups: FilterGroup<unknown>[]) {
  return [...new Set(groups.filter(group => group.options.length || isOn(group)).map(group => group.pill))].map(pill => {
    const last = groups.filter(group => group.pill === pill && isOn(group)).at(-1);
    return { pill, on: last !== undefined, label: last ? last.labels?.[last.value] ?? last.value : pill };
  });
}

/**
 * The same filters on every list: one button for all of them, then one for each. The sheet edits a draft and
 * applies it once, so choosing three filters costs one request. `bleed` is for a parent with the edge margin.
 */
export function FilterBar<Q>({ applied, groups, cleared, onApply, action = "Show results", bleed = false }: {
  applied: Q; groups: (draft: Q) => FilterGroup<Q>[]; cleared: Q; onApply: (query: Q) => void; action?: string; bleed?: boolean;
}) {
  const [open, setOpen] = useState<{ pill?: string }>();
  const pills = filterPills(groups(applied));
  const on = pills.filter(pill => pill.on).length;

  function apply(next: Q) {
    setOpen(undefined);
    onApply(next);
  }

  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={[styles.bar, bleed && styles.bleed]} contentContainerStyle={styles.pills}>
        {pills.length > 1 && (
          <PressableScale onPress={() => setOpen({})} hitSlop={hitSlop} accessibilityLabel={on ? `All filters, ${on} on` : "All filters"} style={[styles.pill, on > 0 && styles.on]}>
            <Icon name="filters" size={18} color={on ? colors.paper : colors.ink} />
            {on > 0 && <Text variant="label" color={colors.paper} style={styles.label}>{on}</Text>}
          </PressableScale>
        )}
        {pills.map(({ pill, on, label }) => (
          <PressableScale key={pill} onPress={() => setOpen({ pill })} hitSlop={hitSlop} accessibilityLabel={on ? `${pill}, ${label}` : pill} accessibilityState={{ selected: on }}
            style={[styles.pill, on && styles.on]}>
            <Text variant="label" color={on ? colors.paper : colors.ink} numberOfLines={1} style={styles.label}>{label}</Text>
            <Icon name="chevron" size={16} color={on ? colors.paper : colors.muted} />
          </PressableScale>
        ))}
      </ScrollView>
      {open && <FilterSheet applied={applied} pill={open.pill} groups={groups} cleared={cleared} action={action} onApply={apply} onClose={() => setOpen(undefined)} />}
    </>
  );
}

function FilterSheet<Q>({ applied, pill, groups, cleared, action, onApply, onClose }: {
  applied: Q; pill?: string; groups: (draft: Q) => FilterGroup<Q>[]; cleared: Q; action: string; onApply: (query: Q) => void; onClose: () => void;
}) {
  const { top, bottom } = useSafeAreaInsets();
  const [draft, setDraft] = useState(applied);
  const shown = groups(draft).filter(group => (group.options.length > 0 || isOn(group)) && (!pill || group.pill === pill));
  /** One button's sheet clears only its own choices. */
  function reset() {
    if (!pill) return onApply(cleared);
    let next = draft;
    for (const { title } of shown) {
      const group = groups(next).find(other => other.title === title);
      if (group && isOn(group)) next = group.pick(group.initial ?? "");
    }
    onApply(next);
  }
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={[styles.backdrop, { paddingTop: top + space.xxl }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close filters" accessibilityRole="button" />
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.head}>
            <Text variant="heading" accessibilityRole="header" style={styles.fill}>{pill ?? "All filters"}</Text>
            <IconButton name="close" label="Close" onPress={onClose} />
          </View>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            {shown.map(group => (
              <Choices key={group.title + group.options.length + group.options[0]} title={shown.length === 1 ? undefined : group.title} options={group.options} labels={group.labels}
                value={group.value} required={group.initial !== undefined} onChange={value => setDraft(group.pick(value))} />
            ))}
          </ScrollView>
          <View style={[styles.actions, { paddingBottom: bottom + space.md }]}>
            <Button title="Reset" quiet onPress={reset} />
            <View style={styles.fill}><Button title={action} onPress={() => onApply(draft)} /></View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** Searches on submit, as on the web, so typing does not wake the database for every letter. `live` is for lists already on the phone. */
export function SearchBox({ value, label, placeholder, live = false, onSearch }: {
  value: string; label: string; placeholder: string; live?: boolean; onSearch: (text: string) => void;
}) {
  const [text, setText] = useState(value);
  return (
    <View style={styles.search}>
      <Icon name="search" size={20} color={colors.muted} />
      <TextInput {...inputTint} value={text} onChangeText={next => { setText(next); if (live) onSearch(next.trim()); }} onSubmitEditing={() => onSearch(text.trim())}
        placeholder={placeholder} placeholderTextColor={colors.muted} accessibilityLabel={label} returnKeyType="search" autoCorrect={false} maxLength={120} style={styles.input} />
      {text !== "" && <IconButton name="close" label="Clear search" color={colors.muted} onPress={() => { setText(""); onSearch(""); }} />}
    </View>
  );
}

/** Switches between two or three lists on one screen. Filters narrow a list, and this one picks it. */
export function Segments<T extends string>({ options, value, onChange }: { options: Record<T, string>; value: T; onChange: (value: T) => void }) {
  return (
    <View style={styles.segments} accessibilityRole="tablist">
      {(Object.keys(options) as T[]).map(key => (
        <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: key === value }} onPress={() => { if (key !== value) onChange(key); }} style={[styles.segment, key === value && styles.current]}>
          <Text variant="label" numberOfLines={1} color={key === value ? colors.shelf : colors.muted}>{options[key]}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const hitSlop = { top: 6, bottom: 6 };
const styles = StyleSheet.create({
  bar: { flexGrow: 0 },
  bleed: { marginHorizontal: -gutter },
  pills: { gap: space.sm, paddingHorizontal: gutter },
  pill: {
    minHeight: 36, maxWidth: 220, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, borderRadius: radius.pill,
    borderWidth: 1, borderColor: colors.sage, backgroundColor: colors.paper,
  },
  on: { backgroundColor: colors.shelf, borderColor: colors.shelf },
  label: { flexShrink: 1, fontSize: 14 },
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(23, 39, 39, 0.45)" },
  sheet: { width: "100%", maxWidth: readingWidth, maxHeight: "100%", alignSelf: "center", borderTopLeftRadius: 20, borderTopRightRadius: 20, overflow: "hidden", backgroundColor: colors.paper },
  head: { flexDirection: "row", alignItems: "center", paddingLeft: gutter, paddingRight: space.sm, paddingTop: space.sm },
  fill: { flex: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { gap: space.xxl, padding: gutter },
  actions: {
    flexDirection: "row", gap: space.md, paddingHorizontal: gutter, paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line, backgroundColor: colors.paper,
  },
  search: { flexDirection: "row", alignItems: "center", paddingLeft: 14, paddingRight: space.xs, borderRadius: radius.control, borderCurve: "continuous", backgroundColor: colors.sunken },
  input: { flex: 1, minHeight: 50, paddingHorizontal: 10, fontSize: 16, color: colors.ink },
  segments: { flexDirection: "row", padding: space.xs, borderRadius: radius.control, borderCurve: "continuous", backgroundColor: colors.sunken },
  segment: { flex: 1, minHeight: 40, alignItems: "center", justifyContent: "center", paddingHorizontal: space.sm, borderRadius: radius.control - 3 },
  current: { backgroundColor: colors.sheet },
});
