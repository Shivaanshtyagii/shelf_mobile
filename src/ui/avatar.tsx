import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import { Text } from "./text";
import { colors } from "./theme";

export function Avatar({ name, photo, size = 40 }: { name: string; photo?: string | null; size?: number }) {
  const shape = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View style={[styles.circle, shape]} accessible={false}>
      <Text variant="label" color={colors.shelf} style={{ fontSize: size * 0.42, lineHeight: size * 0.6 }} allowFontScaling={false}>
        {name.slice(0, 1).toUpperCase()}
      </Text>
      {/* Photo links are signed again on every response. The path identifies the image. */}
      {photo && <Image source={{ uri: photo, cacheKey: photo.split("?")[0] }} style={[StyleSheet.absoluteFill, shape]} transition={150} />}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: "center", justifyContent: "center", backgroundColor: colors.sageSoft, overflow: "hidden" },
});
