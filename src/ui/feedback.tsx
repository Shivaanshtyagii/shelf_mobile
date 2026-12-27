import { useEffect, useSyncExternalStore } from "react";
import { StyleSheet, View, type DimensionValue } from "react-native";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "./controls";
import { Owl } from "./owl";
import { Text } from "./text";
import { colors, motion, radius, space } from "./theme";

/** A full empty or error state: what happened, and the one thing to do next. */
export function Notice({ title, children, action, onAction, mood }: {
  title: string; children?: string; action?: string; onAction?: () => void; mood?: "curious" | "sleep";
}) {
  return (
    <View style={styles.notice}>
      <Owl mood={mood} />
      <Text variant="heading" style={styles.centered}>{title}</Text>
      {children && <Text color={colors.muted} style={styles.centered}>{children}</Text>}
      {action && onAction && <View style={styles.action}><Button title={action} onPress={onAction} quiet /></View>}
    </View>
  );
}

const pulse = { from: { opacity: 1 }, to: { opacity: 0.45 } };

export function Skeleton({ width, height, round = radius.sheet }: { width: DimensionValue; height: number; round?: number }) {
  return <Animated.View accessible={false} style={[styles.skeleton, { width, height, borderRadius: round }]} />;
}

// One toast at a time, callable from mutation handlers without a hook.
let toast: { id: number; text: string } | undefined;
const listeners = new Set<() => void>();

export function showToast(text?: string) {
  toast = text ? { id: (toast?.id ?? 0) + 1, text } : undefined;
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const enter = FadeInDown.duration(220).easing(motion.outEasing);
const exit = FadeOutDown.duration(160);

export function Toaster() {
  const current = useSyncExternalStore(subscribe, () => toast);
  const { bottom } = useSafeAreaInsets();
  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(() => showToast(), 3500);
    return () => clearTimeout(timer);
  }, [current]);

  if (!current) return null;
  return (
    <Animated.View key={current.id} entering={enter} exiting={exit} pointerEvents="none" accessibilityLiveRegion="polite"
      accessibilityRole="alert" style={[styles.toast, { bottom: bottom + 88 }]}>
      <Text variant="label" color={colors.paper}>{current.text}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  notice: { alignItems: "center", gap: space.sm, paddingVertical: 40, paddingHorizontal: space.xxl },
  centered: { textAlign: "center", maxWidth: 320 },
  action: { marginTop: space.md },
  skeleton: {
    backgroundColor: colors.sunken, animationName: pulse, animationDuration: 800,
    animationIterationCount: "infinite", animationDirection: "alternate", animationTimingFunction: "ease-in-out",
  },
  toast: {
    position: "absolute", alignSelf: "center", maxWidth: "88%", paddingVertical: space.md, paddingHorizontal: space.lg,
    borderRadius: radius.control, borderCurve: "continuous", backgroundColor: colors.ink,
  },
});
