import { Link } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated, { css, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring } from "react-native-reanimated";
import type { Card } from "@/features/listings/model";
import { price } from "@/lib/format";
import { Skeleton } from "@/ui/feedback";
import { Text } from "@/ui/text";
import { colors, gutter, motion, space } from "@/ui/theme";
import { Cover, coverHeight } from "./cover";

const coverWidth = 128;
const itemWidth = coverWidth + space.xl;
const lean = -7;
/** A leaning sheet pushes its top corner left by this much, so it needs that room. */
const leanRoom = 20;

/** Every third sheet leans on its neighbour, like the middle book in the logo. */
function leans(index: number) {
  return index % 3 === 1;
}

function ShelfNote({ note, leaning }: { note: Card; leaning: boolean }) {
  const [pressed, setPressed] = useState(false);
  const reduced = useReducedMotion();
  const tilt = useSharedValue(leaning && reduced ? lean : 0);

  useEffect(() => {
    // Plays once, when the shelf is first filled.
    if (leaning && !reduced) tilt.set(withDelay(250, withSpring(lean, { duration: 520, dampingRatio: 0.55 })));
  }, [leaning, reduced, tilt]);

  const settle = useAnimatedStyle(() => ({ transform: [{ rotate: tilt.get() + "deg" }] }));
  return (
    <Link href={`/notes/${note.id}`} asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={`${note.title}, ${note.subject}, ${price(note.priceMinor)}`}
        onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)}
        style={{ width: itemWidth + (leaning ? leanRoom : 0), paddingLeft: leaning ? leanRoom : 0 }}>
        <Animated.View style={[styles.standing, settle]}>
          <Animated.View style={[lift.rest, pressed && lift.pressed]}><Cover note={note} width={coverWidth} /></Animated.View>
        </Animated.View>
        <View style={styles.caption}>
          <Text variant="item" numberOfLines={2} maxFontSizeMultiplier={1.25} style={styles.title}>{note.title}</Text>
          <Text variant="meta" numberOfLines={1}>{note.examName ?? note.subject}</Text>
        </View>
      </Pressable>
    </Link>
  );
}

export function Shelf({ notes }: { notes: Card[] }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.content}>
      <View style={styles.ledge} />
      {notes.map((note, index) => <ShelfNote key={note.id} note={note} leaning={leans(index)} />)}
    </ScrollView>
  );
}

export function ShelfSkeleton() {
  return (
    <View style={[styles.content, styles.loading]}>
      <View style={styles.ledge} />
      {[0, 1, 2].map(index => (
        <View key={index} style={{ width: itemWidth }}>
          <Skeleton width={coverWidth} height={coverHeight(coverWidth)} />
          <View style={styles.caption}><Skeleton width={104} height={16} /><Skeleton width={64} height={12} /></View>
        </View>
      ))}
    </View>
  );
}

const headroom = 22;
const ledgeHeight = 10;

const lift = css.create({
  rest: {
    transform: [{ translateY: 0 }], transitionProperty: "transform", transitionDuration: 140, transitionTimingFunction: motion.out,
  },
  pressed: { transform: [{ translateY: -7 }] },
});

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingHorizontal: gutter, paddingTop: headroom },
  loading: { flexDirection: "row", overflow: "hidden" },
  ledge: {
    position: "absolute", left: 0, right: 0, top: headroom + coverHeight(coverWidth), height: ledgeHeight, backgroundColor: colors.shelf,
    boxShadow: "0 5px 10px rgba(30, 74, 58, 0.16)",
  },
  standing: { alignSelf: "flex-start", transformOrigin: "bottom left" },
  caption: { width: coverWidth, marginTop: ledgeHeight + space.md, gap: 3 },
  title: { fontSize: 15 },
});
