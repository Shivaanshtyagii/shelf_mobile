import { StyleSheet, Text as NativeText, type TextProps } from "react-native";
import { colors, fonts } from "./theme";

const variants = StyleSheet.create({
  // The serif keeps its own line height. Android scales a set one by a different curve than the font, which clips descenders.
  title: { fontFamily: fonts.serifBold, fontSize: 26, letterSpacing: -0.4 },
  heading: { fontFamily: fonts.serifBold, fontSize: 20, letterSpacing: -0.2 },
  item: { fontFamily: fonts.serif, fontSize: 17 },
  body: { fontSize: 16, lineHeight: 24 },
  label: { fontSize: 15, lineHeight: 20, fontWeight: "600" },
  meta: { fontSize: 13, lineHeight: 18, color: colors.muted },
});

type Props = TextProps & { variant?: keyof typeof variants; color?: string };

export function Text({ variant = "body", color, style, ...props }: Props) {
  return <NativeText {...props} style={[styles.base, variants[variant], color ? { color } : null, style]} />;
}

const styles = StyleSheet.create({ base: { color: colors.ink } });
