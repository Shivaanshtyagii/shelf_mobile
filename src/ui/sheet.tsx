import { Modal, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IconButton } from "./controls";
import { Text } from "./text";
import { colors, space } from "./theme";

/**
 * A full screen over the current one, which keeps everything typed underneath. `actions` sit beside the title.
 * `dark` is for photos. The bar stays light, because Android draws this screen's clock and battery in dark ink.
 */
export function FullScreen({ title, onClose, actions, dark = false, children }: {
  title: string; onClose: () => void; actions?: React.ReactNode; dark?: boolean; children: React.ReactNode;
}) {
  const { top } = useSafeAreaInsets();
  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.screen}>
        <View style={[styles.bar, { paddingTop: top + space.xs }]}>
          <IconButton name="close" label="Close" onPress={onClose} />
          <Text variant="label" numberOfLines={1} style={styles.title} accessibilityRole="header">{title}</Text>
          {actions}
        </View>
        <View style={[styles.body, dark && styles.dark]}>{children}</View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  dark: { backgroundColor: colors.ink },
  bar: { flexDirection: "row", alignItems: "center", gap: space.xs, paddingHorizontal: space.sm, paddingBottom: space.xs },
  title: { flex: 1 },
  body: { flex: 1 },
});
