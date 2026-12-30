import { useRouter } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";
import { useMemberAction } from "@/features/account/session";
import { Divider } from "@/ui/controls";
import { Icon, type IconName } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable-scale";
import { RowLink } from "@/ui/row-link";
import { useTabInsets } from "@/ui/tab-insets";
import { Text } from "@/ui/text";
import { colors, column, radius, space } from "@/ui/theme";
import { useCounts } from "./data";
import type { Scope } from "./model";

const kinds: { scope: Scope; icon: IconName; title: string; text: string }[] = [
  { scope: "EXPLORE", icon: "book", title: "Exam notes", text: "Notes and past papers for JEE, NEET and other exams. Everyone can find them." },
  { scope: "CAMPUS_MATERIALS", icon: "campus", title: "College material", text: "Lab manuals, mid-sems and notes for students at your college." },
  { scope: "CAMPUS_MARKETPLACE", icon: "tag", title: "Item for sale", text: "Sell or give away books, gadgets and more on campus." },
];

/** Asks what it is first, because that decides every other question in the form. */
export function Create() {
  const router = useRouter();
  const asMember = useMemberAction();
  const counts = useCounts().data;
  const { paddingTop } = useTabInsets();
  return (
    <ScrollView style={styles.screen} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingTop }}>
      <View style={styles.column}>
        <Text variant="title" accessibilityRole="header">Create a listing</Text>
        <Text color={colors.muted}>What would you like to share?</Text>
        {kinds.map(({ scope, icon, title, text }) => (
          <PressableScale key={scope} accessibilityLabel={`${title}. ${text}`} onPress={() => asMember(() => router.push(`/upload?scope=${scope}`))} style={styles.card}>
            <View style={styles.icon}><Icon name={icon} size={24} color={colors.shelf} /></View>
            <View style={styles.text}><Text variant="item">{title}</Text><Text variant="meta">{text}</Text></View>
            <Icon name="forward" size={18} color={colors.muted} />
          </PressableScale>
        ))}
        {counts && (
          <View>
            {counts.drafts > 0 && (
              <><RowLink href="/listings?show=drafts" style={styles.row}><Text variant="label" style={styles.text}>Continue a draft</Text><Text variant="meta">{counts.drafts}</Text><Icon name="forward" size={18} color={colors.muted} /></RowLink><Divider /></>
            )}
            <RowLink href="/listings" style={styles.row}><Text variant="label" style={styles.text}>My listings</Text><Icon name="forward" size={18} color={colors.muted} /></RowLink>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  column: { ...column, gap: space.lg, paddingVertical: space.lg },
  card: {
    flexDirection: "row", alignItems: "center", gap: space.lg, padding: space.lg, borderRadius: radius.control, borderCurve: "continuous",
    borderWidth: 1, borderColor: colors.line, backgroundColor: colors.sheet,
  },
  icon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: colors.sageSoft },
  text: { flex: 1, gap: 2 },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 50 },
});
