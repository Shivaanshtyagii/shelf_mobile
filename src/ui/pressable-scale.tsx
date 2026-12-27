import { useState } from "react";
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { css } from "react-native-reanimated";
import { motion } from "./theme";

type Props = Omit<PressableProps, "style" | "children"> & { style?: StyleProp<ViewStyle>; children: React.ReactNode };

/** Press feedback for anything button-shaped. Full-width rows tint their background instead. */
export function PressableScale({ style, children, disabled, ...props }: Props) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable accessibilityRole="button" pressRetentionOffset={16} {...props} disabled={disabled}
      onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)}>
      <Animated.View style={[styles.rest, style, pressed && styles.pressed, disabled && styles.disabled]}>
        {children}
      </Animated.View>
    </Pressable>
  );
}

const styles = css.create({
  rest: {
    opacity: 1, transform: [{ scale: 1 }], transitionProperty: ["transform", "opacity"],
    transitionDuration: 120, transitionTimingFunction: motion.out,
  },
  pressed: { transform: [{ scale: 0.97 }] },
  disabled: { opacity: 0.5 },
});
