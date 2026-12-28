import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { useMember } from "@/features/account/session";
import { useSignedIn } from "@/lib/session";
import { IconButton } from "@/ui/controls";
import { Choices } from "@/ui/field";
import { Owl } from "@/ui/owl";
import { PressableScale } from "@/ui/pressable-scale";
import { Text } from "@/ui/text";
import { colors, motion, radius, space } from "@/ui/theme";
import { buddyTips, setBuddyMode, useBuddyPreference, useBuddyReaction, type BuddyScreen } from "./buddy";
import { modeAt, modes, type Mode } from "./preference";

/** The current choice. A first visit's introduction ends by itself. */
function useBuddyMode() {
  const signedIn = useSignedIn();
  const memberId = useMember().data?.id;
  const known = !signedIn || memberId !== undefined;
  const preference = useBuddyPreference(signedIn ? memberId ?? null : undefined);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (typeof preference !== "number") return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, preference - Date.now()) + 50);
    return () => clearTimeout(timer);
  }, [preference]);
  return { mode: known ? modeAt(preference, now) : undefined, choose: (mode: Mode) => setBuddyMode(mode, signedIn ? memberId : undefined) };
}

/**
 * Study Buddy with one tip for this screen. It is part of the page and scrolls with it, so it never covers a control.
 * Tap the owl to wake it or let it sleep.
 */
export function BuddyTip({ screen }: { screen: BuddyScreen }) {
  const { mode, choose } = useBuddyMode();
  const reaction = useBuddyReaction();
  const [dismissed, setDismissed] = useState(false);
  if (!mode || mode === "Hide") return null;
  const awake = mode === "On";
  return (
    <View style={styles.row}>
      <PressableScale onPress={() => { setDismissed(false); choose(awake ? "Quiet" : "On"); }} hitSlop={8}
        accessibilityLabel={awake ? "Study Buddy, awake" : "Study Buddy, asleep"} accessibilityHint={awake ? "Lets it sleep and hides the tips" : "Wakes it up for a tip"}>
        <MovingOwl mood={reaction?.mood ?? (awake ? "curious" : "sleep")} />
      </PressableScale>
      {awake && !dismissed && (
        <View style={styles.bubble}>
          <Text variant="meta" color={colors.ink} style={styles.tip}>{buddyTips[screen]}</Text>
          <IconButton name="close" label="Dismiss tip" color={colors.muted} onPress={() => setDismissed(true)} />
        </View>
      )}
    </View>
  );
}

/** Breathes a few times when it wakes, then rests, so an open page isn't redrawn for ever. With reduced motion only its eyes show its mood. */
function MovingOwl({ mood }: { mood: "curious" | "sleep" | "happy" | "alert" }) {
  const reduced = useReducedMotion();
  const breath = useSharedValue(0), hop = useSharedValue(0);
  const [blinking, setBlinking] = useState(false);
  const awake = mood !== "sleep";

  useEffect(() => {
    if (reduced || !awake) { breath.set(withTiming(0, { duration: reduced ? 0 : 200 })); return; }
    // An even number of halves ends where it began.
    breath.set(withRepeat(withTiming(1, { duration: 1300 }), 6, true));
  }, [awake, reduced, breath]);

  useEffect(() => {
    if (reduced || (mood !== "happy" && mood !== "alert")) return;
    const step = { duration: 130, easing: motion.outEasing };
    hop.set(mood === "happy" ? withSequence(withTiming(-7, step), withTiming(0, step), withTiming(-5, step), withTiming(0, step)) : withSequence(withTiming(-3, step), withDelay(260, withTiming(0, step))));
  }, [mood, reduced, hop]);

  useEffect(() => {
    if (reduced || mood !== "curious") return;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => { timer = setTimeout(() => { setBlinking(true); timer = setTimeout(() => { setBlinking(false); next(); }, 130); }, 3200 + Math.random() * 2600); };
    next();
    return () => { clearTimeout(timer); setBlinking(false); };
  }, [mood, reduced]);

  const moving = useAnimatedStyle(() => ({ transform: [{ translateY: hop.get() }, { scaleY: 1 + breath.get() * 0.025 }] }));
  return <Animated.View style={[styles.owl, moving]}><Owl size={52} mood={mood} blinking={blinking} /></Animated.View>;
}

/** Under You, where a hidden owl can be brought back. */
export function BuddySetting() {
  const { mode, choose } = useBuddyMode();
  if (!mode) return null;
  return <Choices title="Study Buddy" required options={Object.keys(modes) as Mode[]} labels={modes} value={mode} onChange={next => next && choose(next)} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 56 },
  owl: { transformOrigin: "bottom" },
  bubble: { flex: 1, flexDirection: "row", alignItems: "center", paddingLeft: 14, borderRadius: radius.control, borderCurve: "continuous", backgroundColor: colors.sageSoft },
  tip: { flex: 1, paddingVertical: space.sm },
});
