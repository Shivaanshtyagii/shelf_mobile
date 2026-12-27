import { Link, type LinkProps } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, type PressableProps, type ViewStyle } from "react-native";
import { colors } from "./theme";

/** A full-width row that opens a screen. It tints when pressed. `Link asChild` drops function styles, hence the state. */
export function RowLink({ href, push, style, children, ...accessibility }: Pick<LinkProps, "href" | "push"> & Pick<PressableProps, "accessibilityLabel" | "accessibilityActions" | "onAccessibilityAction"> & {
  style?: ViewStyle; children: React.ReactNode;
}) {
  const [pressed, setPressed] = useState(false);
  return (
    <Link href={href} push={push} asChild>
      <Pressable accessibilityRole="link" {...accessibility} onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)}
        style={StyleSheet.flatten([style, pressed && styles.pressed])}>
        {children}
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({ pressed: { backgroundColor: colors.sunken } });
