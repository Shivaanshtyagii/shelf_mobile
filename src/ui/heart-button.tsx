import { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { css, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { compact } from "@/lib/format";
import { Icon } from "./icon";
import { PressableScale } from "./pressable-scale";
import { Text } from "./text";
import { colors, motion } from "./theme";

/** Give this a `key` per item inside recycled lists, so a reused row never replays the pop. */
export function HeartButton({ liked, likes, subject, size = 20, onPress }: {
  liked: boolean; likes: number; subject: string; size?: number; onPress: () => void;
}) {
  const scale = useSharedValue(1);
  const reduced = useReducedMotion();
  const wasLiked = useRef(liked);

  useEffect(() => {
    if (liked && !wasLiked.current && !reduced) {
      scale.set(withSequence(withTiming(0.8, { duration: 70 }), withSpring(1, { duration: 280, dampingRatio: 0.45 })));
    }
    wasLiked.current = liked;
  }, [liked, reduced, scale]);

  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <PressableScale onPress={onPress} hitSlop={8} style={styles.button} accessibilityState={{ selected: liked }}
      accessibilityLabel={(liked ? "Unlike " : "Like ") + subject + ", " + likes + (likes === 1 ? " like" : " likes")}>
      <Animated.View style={pop}>
        <Icon name="heart" size={size} color={colors.muted} />
        <Animated.View style={[fill.layer, { opacity: liked ? 1 : 0 }]}>
          <Icon name="heart" size={size} color={colors.heart} filled />
        </Animated.View>
      </Animated.View>
      <View style={styles.count}>
        {likes > 0 && <Text variant="meta" color={liked ? colors.heart : colors.muted} style={styles.number}>{compact(likes)}</Text>}
      </View>
    </PressableScale>
  );
}

const fill = css.create({
  layer: { ...StyleSheet.absoluteFill, transitionProperty: "opacity", transitionDuration: 120, transitionTimingFunction: motion.out },
});

const styles = StyleSheet.create({
  button: { minHeight: 36, flexDirection: "row", alignItems: "center", gap: 5 },
  count: { minWidth: 28 },
  number: { fontVariant: ["tabular-nums"], fontWeight: "600" },
});
