import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { googlePlaces } from "@/lib/config";
import { message } from "@/lib/errors";
import { findPlaces, newSearchSession, searchesPerForm, shortestSearch } from "@/lib/places";
import { useDebounced } from "@/lib/use-debounced";
import { Field } from "@/ui/field";
import { Text } from "@/ui/text";
import { colors, radius, space } from "@/ui/theme";
import { PickupPlace } from "./pickup-map";

type Value = { address: string; placeId: string | null };

/** An address to type, with Google's suggestions where they are switched on. Typing over a chosen place forgets its id. */
export function PlaceField({ label, hint, value, onChange, maxLength = 240, preview = true }: {
  label: string; hint?: string; value: Value; onChange: (value: Value) => void; maxLength?: number; preview?: boolean;
}) {
  const [session] = useState(newSearchSession);
  const [typed, setTyped] = useState("");
  const [settled, setSettled] = useState(value.address.trim());
  const searches = useRef(0);
  const term = useDebounced(typed.trim(), 500);
  const places = useQuery({
    queryKey: ["places", term], staleTime: Infinity, retry: false,
    enabled: googlePlaces && !value.placeId && term.length >= shortestSearch && term === typed.trim(),
    queryFn: ({ signal }) => ++searches.current > searchesPerForm ? [] : findPlaces(term, session, signal),
  });
  const suggestions = !value.placeId && typed ? places.data ?? [] : [];
  return (
    <View style={styles.field}>
      <Field prose label={label} hint={hint} value={value.address} maxLength={maxLength}
        onChangeText={address => { setTyped(address); onChange({ address, placeId: null }); }} onBlur={() => setSettled(value.address.trim())} />
      {suggestions.length > 0 && (
        <View style={styles.list}>
          {suggestions.map(place => (
            <Pressable key={place.placeId} accessibilityRole="button" style={({ pressed }) => [styles.option, pressed && styles.pressed]}
              onPress={() => {
                const address = place.address.slice(0, maxLength);
                onChange({ address, placeId: place.placeId });
                setTyped("");
                setSettled(address);
              }}>
              <Text>{place.address}</Text>
            </Pressable>
          ))}
          {/* Google asks for its name beside suggestions that are shown without a map. */}
          <Text variant="meta" style={styles.credit}>Google Maps</Text>
        </View>
      )}
      {places.isError && !value.placeId && <Text variant="meta">{message(places.error)}</Text>}
      {preview && settled !== "" && settled === value.address.trim() && <PickupPlace address={settled} placeId={value.placeId} label="Meet at" />}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.sm },
  list: { overflow: "hidden", borderRadius: radius.control, borderCurve: "continuous", backgroundColor: colors.sunken },
  option: { minHeight: 48, justifyContent: "center", paddingHorizontal: 14, paddingVertical: space.sm },
  pressed: { backgroundColor: colors.sageSoft },
  credit: { paddingHorizontal: 14, paddingBottom: space.sm, textAlign: "right" },
});
