import * as Haptics from "expo-haptics";
import { useState } from "react";
import { StyleSheet, TextInput, View, type TextInputInstance, type TextInputProps } from "react-native";
import { Chip } from "./controls";
import { Text } from "./text";
import { colors, inputTint, radius, space } from "./theme";

/** `prose` is for sentences. Without it the field suits emails, codes and names of things. */
export function Field({ label, hint, ref, prose = false, style, ...props }: TextInputProps & {
  label: string; hint?: string; prose?: boolean; ref?: React.Ref<TextInputInstance>;
}) {
  return (
    <View style={styles.field}>
      <Text variant="label">{label}</Text>
      <TextInput ref={ref} {...inputTint} accessibilityLabel={label} accessibilityHint={hint} autoCapitalize={prose ? "sentences" : "none"} autoCorrect={prose}
        placeholderTextColor={colors.muted} style={[styles.input, props.multiline && styles.tall, style]} {...props} />
      {hint && <Text variant="meta">{hint}</Text>}
    </View>
  );
}

const collapsed = 12;

/** One choice out of a list, as chips. Leave out `title` where the screen already says it. Tapping the current one clears it, unless the choice is `required`. */
export function Choices<T extends string>({ title, options, value, onChange, labels, required = false }: {
  title?: string; options: readonly T[]; value: T | ""; onChange: (value: T | "") => void; labels?: Partial<Record<T, string>>; required?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  if (!options.length) return null;
  const all = value && !options.includes(value) ? [value, ...options] : options;
  const shown = expanded ? all : all.filter((option, index) => index < collapsed || option === value);
  return (
    <View style={styles.section}>
      {title && <Text variant="heading" accessibilityRole="header">{title}</Text>}
      <View style={styles.choices}>
        {shown.map(option => (
          <Chip key={option} label={labels?.[option] ?? option} selected={option === value} onPress={() => {
            void Haptics.selectionAsync();
            if (option !== value) onChange(option);
            else if (!required) onChange("");
          }} />
        ))}
        {shown.length < all.length && <Chip label={`Show all ${all.length}`} onPress={() => setExpanded(true)} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.sm },
  input: {
    minHeight: 50, paddingHorizontal: 14, fontSize: 16, color: colors.ink, backgroundColor: colors.sunken,
    borderRadius: radius.control, borderCurve: "continuous",
  },
  tall: { minHeight: 124, paddingTop: 14, paddingBottom: 14, textAlignVertical: "top" },
  section: { gap: space.md },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
