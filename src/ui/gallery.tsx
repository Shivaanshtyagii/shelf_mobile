import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useState } from "react";
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { GestureDetector, GestureHandlerRootView, useExclusiveGestures, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Button, IconButton } from "./controls";
import { FullScreen } from "./sheet";
import { Text } from "./text";
import { colors, motion, radius, space } from "./theme";

/** `load` finds a photo that needs permission. A public one has its address right away. */
export type Photo = { key: string; uri?: string; load?: (signal: AbortSignal) => Promise<string> };

const maxZoom = 5;

function usePhoto({ key, uri, load }: Photo) {
  const found = useQuery({ queryKey: ["photo", key], enabled: !uri && !!load, staleTime: Infinity, gcTime: 60_000, retry: 1, queryFn: ({ signal }) => load!(signal) });
  return { uri: uri ?? found.data, failed: found.isError, retry: () => void found.refetch() };
}

/** A row of photos. Tapping one opens it on the whole screen, where it can be swiped, zoomed and shared. */
export function PhotoStrip({ photos, title, onShare, width = 220, sheets = false }: {
  photos: Photo[]; title: string; onShare?: (index: number) => void; width?: number;
  /** For pages of a document: upright, and cut at the bottom instead of all around. */
  sheets?: boolean;
}) {
  const [open, setOpen] = useState<number>();
  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
        {photos.map((photo, index) => (
          <Thumbnail key={photo.key} photo={photo} width={width} sheet={sheets} label={`${title}, photo ${index + 1} of ${photos.length}`} onPress={() => setOpen(index)} />
        ))}
      </ScrollView>
      {open !== undefined && <Gallery photos={photos} title={title} start={open} onShare={onShare} onClose={() => setOpen(undefined)} />}
    </>
  );
}

function Thumbnail({ photo, width, sheet, label, onPress }: { photo: Photo; width: number; sheet: boolean; label: string; onPress: () => void }) {
  const { uri, failed } = usePhoto(photo);
  const [broken, setBroken] = useState(false);
  return (
    <Pressable accessibilityRole="imagebutton" accessibilityLabel={label} accessibilityHint="Opens the photo on the whole screen" onPress={onPress}
      style={[styles.thumbnail, { width, height: width * (sheet ? 1.36 : 0.75) }]}>
      {uri && <Image source={photo.uri ? { uri, cacheKey: photo.key } : uri} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={sheet ? "top" : "center"} cachePolicy={photo.uri ? "disk" : "memory"} recyclingKey={photo.key} transition={150} onLoad={() => setBroken(false)} onError={() => setBroken(true)} />}
      {(failed || broken) && <Text variant="meta" style={styles.missing}>{sheet ? "Page" : "Photo"} unavailable</Text>}
    </Pressable>
  );
}

function Gallery({ photos, title, start, onShare, onClose }: { photos: Photo[]; title: string; start: number; onShare?: (index: number) => void; onClose: () => void }) {
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(start);
  const [zoomed, setZoomed] = useState(false);
  return (
    <FullScreen dark title={photos.length > 1 ? `${index + 1} of ${photos.length}` : title} onClose={onClose}
      actions={onShare && <IconButton name="share" label={`Save or share photo ${index + 1}`} onPress={() => onShare(index)} />}>
      <GestureHandlerRootView style={styles.fill}>
        {/* The key starts again at the same photo when the phone is turned. */}
        <FlatList key={width} data={photos} keyExtractor={photo => photo.key} horizontal pagingEnabled scrollEnabled={!zoomed} showsHorizontalScrollIndicator={false}
          initialScrollIndex={index} getItemLayout={(_data, at) => ({ length: width, offset: width * at, index: at })} initialNumToRender={1} windowSize={3}
          onMomentumScrollEnd={event => setIndex(Math.min(photos.length - 1, Math.max(0, Math.round(event.nativeEvent.contentOffset.x / width))))}
          renderItem={({ item, index: at }) => (
            <View style={{ width }}><FullPhoto photo={item} label={`${title}, photo ${at + 1} of ${photos.length}`} active={at === index} onZoom={setZoomed} /></View>
          )} />
      </GestureHandlerRootView>
    </FullScreen>
  );
}

function FullPhoto({ photo, label, active, onZoom }: { photo: Photo; label: string; active: boolean; onZoom: (zoomed: boolean) => void }) {
  const { uri, failed, retry } = usePhoto(photo);
  const [state, setState] = useState<"loading" | "ready" | "broken">("loading");
  const [attempt, setAttempt] = useState(0);
  if (failed || state === "broken") {
    return (
      <View style={styles.state}>
        <Text color={colors.paper}>This photo didn’t load.</Text>
        <Button title="Try again" quiet onPress={() => { setState("loading"); setAttempt(attempt + 1); retry(); }} />
      </View>
    );
  }
  return (
    <View style={styles.fill}>
      {uri && (
        <Zoomable key={String(active)} onZoom={onZoom}>
          <Image key={attempt} source={photo.uri ? { uri, cacheKey: photo.key } : uri} style={styles.fill} contentFit="contain" cachePolicy={photo.uri ? "disk" : "memory"} accessible accessibilityRole="image" accessibilityLabel={label}
            onLoad={() => setState("ready")} onError={() => setState("broken")} />
        </Zoomable>
      )}
      {state === "loading" && <View style={[StyleSheet.absoluteFill, styles.state]} pointerEvents="none"><ActivityIndicator color={colors.paper} accessibilityLabel="Loading photo" /></View>}
    </View>
  );
}

/** Pinch, drag while zoomed, and double tap. The photo never leaves the screen, and springs back below its own size. */
function Zoomable({ children, onZoom }: { children: React.ReactNode; onZoom: (zoomed: boolean) => void }) {
  const reduced = useReducedMotion();
  const [zoomed, setZoomed] = useState(false);
  const size = useSharedValue({ width: 1, height: 1 });
  const scale = useSharedValue(1), x = useSharedValue(0), y = useSharedValue(0);
  const start = useSharedValue({ scale: 1, x: 0, y: 0, focalX: 0, focalY: 0 });

  function report(next: boolean) {
    setZoomed(next);
    onZoom(next);
  }

  function limit(value: number, length: number, at: number) {
    "worklet";
    const room = Math.max(0, (length * at - length) / 2);
    return Math.min(room, Math.max(-room, value));
  }

  function moveTo(next: number, nextX: number, nextY: number) {
    "worklet";
    const timing = { duration: reduced ? 0 : 200, easing: motion.outEasing };
    scale.set(withTiming(next, timing));
    x.set(withTiming(limit(nextX, size.get().width, next), timing));
    y.set(withTiming(limit(nextY, size.get().height, next), timing));
    scheduleOnRN(report, next > 1);
  }

  const pinch = usePinchGesture({
    onActivate: event => {
      "worklet";
      start.set({ scale: scale.get(), x: x.get(), y: y.get(), focalX: event.focalX - size.get().width / 2, focalY: event.focalY - size.get().height / 2 });
    },
    onUpdate: event => {
      "worklet";
      const from = start.get();
      const next = Math.min(maxZoom, Math.max(0.8, from.scale * event.scale)), change = next / from.scale;
      scale.set(next);
      // The point between the fingers stays under them.
      x.set(limit(from.focalX - (from.focalX - from.x) * change, size.get().width, next));
      y.set(limit(from.focalY - (from.focalY - from.y) * change, size.get().height, next));
    },
    onDeactivate: () => {
      "worklet";
      if (scale.get() < 1.05) moveTo(1, 0, 0);
      else scheduleOnRN(report, true);
    },
  });
  // Off at normal size, so a sideways swipe turns to the next photo.
  const drag = usePanGesture({
    enabled: zoomed, averageTouches: true,
    onUpdate: event => {
      "worklet";
      x.set(limit(x.get() + event.changeX, size.get().width, scale.get()));
      y.set(limit(y.get() + event.changeY, size.get().height, scale.get()));
    },
  });
  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    onDeactivate: event => {
      "worklet";
      if (scale.get() > 1) return moveTo(1, 0, 0);
      moveTo(2.5, (size.get().width / 2 - event.x) * 1.5, (size.get().height / 2 - event.y) * 1.5);
    },
  });
  const gesture = useExclusiveGestures(useSimultaneousGestures(pinch, drag), doubleTap);
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() }] }));

  return (
    <GestureDetector gesture={gesture}>
      <View style={styles.fill} collapsable={false} onLayout={event => size.set({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })}>
        <Animated.View style={[styles.fill, moved]}>{children}</Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  strip: { gap: space.sm },
  thumbnail: { alignItems: "center", justifyContent: "center", overflow: "hidden", borderRadius: radius.control, borderCurve: "continuous", backgroundColor: colors.sunken },
  missing: { textAlign: "center" },
  state: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.lg, padding: space.xxl },
});
