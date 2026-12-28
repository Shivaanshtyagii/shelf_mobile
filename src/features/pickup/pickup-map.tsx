import { useState } from "react";
import { ActivityIndicator, Linking, StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";
import { webUrl } from "@/lib/config";
import { mapFrame, mapPage, mapsLink } from "@/lib/places";
import { Button } from "@/ui/controls";
import { showToast } from "@/ui/feedback";
import { Icon } from "@/ui/icon";
import { Text } from "@/ui/text";
import { colors, radius, space } from "@/ui/theme";

/** Where to meet, with a map on request. Nothing is loaded from Google until someone asks for it. */
export function PickupPlace({ address, placeId, label = "Pickup at" }: { address: string; placeId?: string | null; label?: string }) {
  const [shown, setShown] = useState(false);
  return (
    <View style={styles.place}>
      <View style={styles.line}>
        <Icon name="pin" size={18} color={colors.leaf} />
        <Text variant="meta" selectable style={styles.address}>{label} {address}</Text>
      </View>
      <View style={styles.actions}>
        <Button title={shown ? "Hide map" : "Show map"} quiet onPress={() => setShown(!shown)} />
        <Button title="Open in Google Maps" quiet onPress={() => void openMaps(address, placeId)} />
      </View>
      {shown && <PickupMap key={address + placeId} address={address} placeId={placeId} />}
    </View>
  );
}

function openMaps(address: string, placeId?: string | null) {
  return Linking.openURL(mapsLink(address, placeId)).catch(() => showToast("No app on this phone can open the map."));
}

function PickupMap({ address, placeId }: { address: string; placeId?: string | null }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <Text variant="meta">The map didn’t load. You can still open it in Google Maps.</Text>;
  return (
    <View style={styles.map} accessible accessibilityLabel={`Map of ${address}`}>
      {/* The website's address is the referrer that Google's key is restricted to. */}
      <WebView source={{ html: mapPage(mapFrame(address, placeId)), baseUrl: webUrl }} style={styles.web} incognito thirdPartyCookiesEnabled={false} geolocationEnabled={false}
        startInLoadingState renderLoading={() => <View style={[StyleSheet.absoluteFill, styles.loading]}><ActivityIndicator color={colors.shelf} /></View>}
        onError={() => setFailed(true)} setSupportMultipleWindows={false} nestedScrollEnabled
        onShouldStartLoadWithRequest={({ url, isTopFrame }) => {
          // Links inside the map leave for the Maps app. The frame itself stays.
          if (isTopFrame === false || url === "about:blank" || url.startsWith(webUrl)) return true;
          void openMaps(address, placeId);
          return false;
        }} />
    </View>
  );
}

const styles = StyleSheet.create({
  place: { gap: space.sm },
  line: { flexDirection: "row", gap: space.xs },
  address: { flex: 1 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  map: { height: 220, overflow: "hidden", borderRadius: radius.control, borderCurve: "continuous", backgroundColor: colors.sunken },
  web: { flex: 1, backgroundColor: colors.sunken },
  loading: { alignItems: "center", justifyContent: "center", backgroundColor: colors.sunken },
});
