import { StyleSheet } from "react-native";
import { useKeyboardState } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radius, space } from "./theme";

/** Bottom padding for a writing bar: clear of the home indicator, and snug when the keyboard covers it. */
export function useDockPadding() {
  const { bottom } = useSafeAreaInsets();
  const keyboardOpen = useKeyboardState(state => state.height > 0);
  return { paddingBottom: keyboardOpen ? space.sm : Math.max(bottom, space.sm) };
}

/** The text box in a writing bar. It grows with what is typed, up to a few lines. */
export const { dockInput } = StyleSheet.create({
  dockInput: {
    flex: 1, minHeight: 44, maxHeight: 132, paddingHorizontal: 14, paddingTop: 11, paddingBottom: 11, fontSize: 16, color: colors.ink,
    borderRadius: radius.control, borderCurve: "continuous", backgroundColor: colors.sunken,
  },
});
