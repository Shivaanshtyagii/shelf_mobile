import { cubicBezier, Easing } from "react-native-reanimated";

// Colours come from the ShelfHub logo and the web app's stylesheet.
export const colors = {
  paper: "#FFFDF6",
  sunken: "#F2EFE3",
  sheet: "#FFFFFF",
  ink: "#172727",
  muted: "#55676A",
  line: "#E4E1D3",
  shelf: "#1E4A3A",
  sage: "#A9C6B8",
  sageSoft: "#E3EDE4",
  leaf: "#0B7450",
  heart: "#D34249",
  star: "#D9960F",
  danger: "#96291E",
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 32 } as const;
export const radius = { sheet: 4, control: 12, pill: 999 } as const;

/** Screen edge margin, and the widest a single reading column should get on tablets. */
export const gutter = space.xl;
export const readingWidth = 680;
/** A centred reading column with the edge margin. Spread it into a style. */
export const column = { width: "100%", maxWidth: readingWidth, alignSelf: "center", paddingHorizontal: gutter } as const;

export const fonts = { serif: "Literata_500Medium", serifBold: "Literata_600SemiBold" } as const;

export const motion = {
  out: cubicBezier(0.23, 1, 0.32, 1),
  outEasing: Easing.bezier(0.23, 1, 0.32, 1),
} as const;

/** Caret and selection for every text field. iOS takes one tint and lightens the highlight itself. */
export const inputTint = process.env.EXPO_OS === "ios"
  ? { selectionColor: colors.leaf }
  : { cursorColor: colors.leaf, selectionHandleColor: colors.leaf, selectionColor: colors.sage };
