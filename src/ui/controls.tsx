import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Icon, type IconName } from "./icon";
import { PressableScale } from "./pressable-scale";
import { Text } from "./text";
import { colors, column, radius, space } from "./theme";

export function Button({ title, icon, onPress, quiet = false, busy = false, disabled = false }: {
  title: string; icon?: IconName; onPress: () => void; quiet?: boolean; busy?: boolean; disabled?: boolean;
}) {
  const color = quiet ? colors.shelf : colors.paper;
  return (
    <PressableScale onPress={onPress} disabled={disabled || busy} accessibilityState={{ busy, disabled: disabled || busy }}
      style={[styles.button, quiet && styles.quiet]}>
      {busy ? <ActivityIndicator size="small" color={color} /> : icon && <Icon name={icon} size={20} color={color} />}
      <Text variant="label" color={color}>{title}</Text>
    </PressableScale>
  );
}

/** `settled` is for a choice already made, like Following: it steps back where a selected filter stands out. */
export function Chip({ label, accessibilityLabel = label, selected = false, settled = false, removable = false, onPress }: {
  label: string; accessibilityLabel?: string; selected?: boolean; settled?: boolean; removable?: boolean; onPress: () => void;
}) {
  const color = selected ? colors.paper : settled ? colors.muted : colors.shelf;
  return (
    <PressableScale onPress={onPress} hitSlop={{ top: 6, bottom: 6 }} accessibilityState={{ selected: selected || settled }}
      accessibilityLabel={removable ? "Remove filter " + label : accessibilityLabel} style={[styles.chip, selected && styles.chipSelected, settled && styles.chipSettled]}>
      <Text variant="label" color={color} numberOfLines={1} style={styles.chipLabel}>{label}</Text>
      {removable && <Icon name="close" size={14} color={color} />}
    </PressableScale>
  );
}

export function IconButton({ name, label, onPress, color, filled, selected }: {
  name: IconName; label: string; onPress: () => void; color?: string; filled?: boolean; selected?: boolean;
}) {
  return (
    <PressableScale onPress={onPress} hitSlop={4} accessibilityLabel={label} accessibilityState={{ selected }} style={styles.icon}>
      <Icon name={name} color={color} filled={filled} />
    </PressableScale>
  );
}

export function Divider() {
  return <View style={styles.divider} />;
}

/** A divider between rows that keep to the reading column. */
export function ColumnDivider() {
  return <View style={column}><Divider /></View>;
}

const styles = StyleSheet.create({
  button: {
    minHeight: 50, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm,
    paddingHorizontal: space.xl, borderRadius: radius.control, borderCurve: "continuous", backgroundColor: colors.shelf,
  },
  quiet: { backgroundColor: colors.sageSoft },
  chip: {
    minHeight: 36, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14,
    borderRadius: radius.pill, backgroundColor: colors.sageSoft,
  },
  chipSelected: { backgroundColor: colors.shelf },
  chipSettled: { backgroundColor: colors.sunken },
  chipLabel: { flexShrink: 1, fontSize: 14 },
  icon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
});
