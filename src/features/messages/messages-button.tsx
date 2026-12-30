import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { IconButton } from "@/ui/controls";
import { Text } from "@/ui/text";
import { colors } from "@/ui/theme";
import { useUnread } from "./data";

/** Opens the inbox from the top corner of the main tabs, with what is waiting there. */
export function MessagesButton() {
  const router = useRouter();
  const unread = useUnread().data ?? 0;
  return (
    <View>
      <IconButton name="message" label={unread ? `Messages, ${unread} unread` : "Messages"} color={colors.shelf} onPress={() => router.push("/messages")} />
      {unread > 0 && (
        <View style={styles.badge} pointerEvents="none">
          <Text allowFontScaling={false} style={styles.count}>{unread > 99 ? "99+" : unread}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { position: "absolute", top: 3, right: 1, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: colors.heart },
  count: { fontSize: 11, lineHeight: 14, fontWeight: "700", color: colors.sheet },
});
