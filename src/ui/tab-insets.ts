import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * Top padding for the scroll view at the root of a tab. Pair it with contentInsetAdjustmentBehavior="automatic":
 * iOS then adds the status bar inset itself, so only Android needs it as padding.
 */
export function useTabInsets() {
  const { top } = useSafeAreaInsets();
  return { statusBar: top, paddingTop: process.env.EXPO_OS === "ios" ? 0 : top };
}
