import { StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { message } from "@/lib/errors";
import { Notice, Skeleton } from "./feedback";
import { Text } from "./text";
import { colors, gutter, readingWidth, space } from "./theme";

/** A scrolling screen in one reading column. Fields stay above the keyboard. */
export function Page({ title, children }: { title?: string; children: React.ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <KeyboardAwareScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingBottom: bottom + space.xxl }]}
      keyboardShouldPersistTaps="handled" bottomOffset={56}>
      {title && <Text variant="title" accessibilityRole="header">{title}</Text>}
      {children}
    </KeyboardAwareScrollView>
  );
}

/** What a page shows until its data is there. Returns nothing once it is. */
export function Loading({ query, title }: { query: { isPending: boolean; isLoadingError: boolean; error: unknown; refetch: () => unknown }; title: string }) {
  if (query.isLoadingError) return <Notice title={title} action="Try again" onAction={() => void query.refetch()}>{message(query.error)}</Notice>;
  if (!query.isPending) return null;
  return <View style={styles.loading}><Skeleton width="55%" height={22} /><Skeleton width="90%" height={15} /><Skeleton width="75%" height={15} /></View>;
}

/** Why the last action failed, next to the button that failed. */
export function Failure({ error }: { error: unknown }) {
  const text = error ? message(error) : "";
  return text ? <Text color={colors.danger} accessibilityRole="alert" selectable>{text}</Text> : null;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { gap: space.xl, padding: gutter, width: "100%", maxWidth: readingWidth, alignSelf: "center" },
  loading: { gap: space.md, paddingVertical: space.lg },
});
