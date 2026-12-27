import { useRouter } from "expo-router";
import { ScrollView, StyleSheet } from "react-native";
import { memberGapText } from "@/lib/config";
import { useSignedIn } from "@/lib/session";
import { Notice } from "@/ui/feedback";
import { colors } from "@/ui/theme";

/** Asks a guest to sign in. When this build can't sign anyone in, it says so instead of offering a button that fails. */
export function SignInNotice({ title, children }: { title: string; children: string }) {
  const router = useRouter();
  return memberGapText
    ? <Notice title={title}>{memberGapText}</Notice>
    : <Notice title={title} action="Sign in" onAction={() => router.push("/sign-in")}>{children}</Notice>;
}

/** A whole screen that needs a member, including when it is opened from a link. */
export function MembersOnly({ title, reason, children }: { title: string; reason: string; children: React.ReactNode }) {
  if (useSignedIn()) return children;
  return <ScrollView style={styles.screen}><SignInNotice title={title}>{reason}</SignInNotice></ScrollView>;
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: colors.paper } });
