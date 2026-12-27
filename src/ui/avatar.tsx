import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import { Text } from "./text";
import { colors } from "./theme";

/** Up to two initials, for people without a photo. */
export function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0] ?? "").join("").toUpperCase();
}

/** `photo` is a signed link that came with the person. `file` is a picture that is already on this phone. */
export function Avatar({ name, photo, file, size = 40 }: { name: string; photo?: string | null; file?: { uri?: string; onError: () => void }; size?: number }) {
  const shape = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View style={[styles.circle, shape]} accessible={false}>
      <Text variant="label" color={colors.shelf} style={{ fontSize: size * 0.36, lineHeight: size * 0.6 }} allowFontScaling={false}>
        {initials(name)}
      </Text>
      {/* Photo links are signed again on every response. The path identifies the image. */}
      {photo && <Image source={{ uri: photo, cacheKey: photo.split("?")[0] }} style={[StyleSheet.absoluteFill, shape]} transition={150} />}
      {file?.uri && <Image source={file.uri} onError={file.onError} recyclingKey={file.uri} cachePolicy="memory" style={[StyleSheet.absoluteFill, shape]} transition={{ duration: 150, skipOnCacheHit: "all" }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: "center", justifyContent: "center", backgroundColor: colors.sageSoft, overflow: "hidden" },
});
