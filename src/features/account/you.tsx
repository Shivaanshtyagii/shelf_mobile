import { useMutation } from "@tanstack/react-query";
import { useRouter, type Href } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";
import { BuddySetting } from "@/features/buddy/buddy-tip";
import { useCounts } from "@/features/listings/data";
import { MessagesButton } from "@/features/messages/messages-button";
import { OwnAvatar } from "@/features/messages/peer-avatar";
import { message } from "@/lib/errors";
import { count } from "@/lib/format";
import { sendEmailCode, useSignedIn } from "@/lib/session";
import { Button, Divider } from "@/ui/controls";
import { showToast, Skeleton } from "@/ui/feedback";
import { Icon } from "@/ui/icon";
import { RowLink } from "@/ui/row-link";
import { useTabInsets } from "@/ui/tab-insets";
import { Text } from "@/ui/text";
import { colors, column, space } from "@/ui/theme";
import { useCollege } from "./college-data";
import { SignInNotice } from "./members-only";
import { useMember, useSignOut } from "./session";

export function You() {
  const router = useRouter();
  const signedIn = useSignedIn();
  const member = useMember();
  const signOut = useSignOut();
  const email = member.data?.email ?? "";
  const sendCode = useMutation({
    mutationFn: sendEmailCode,
    onSuccess: () => router.push("/sign-in?step=code"),
    onError: error => showToast(message(error)),
  });
  const { paddingTop } = useTabInsets();

  return (
    <ScrollView style={styles.screen} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingTop }}>
      <View style={styles.column}>
        <View style={styles.top}><Text variant="title" accessibilityRole="header">You</Text><MessagesButton /></View>
        {!signedIn ? (
          <><SignInNotice title="Join the conversation">Share, save and discuss notes with your ShelfHub account.</SignInNotice><BuddySetting /></>
        ) : (
          <>
            <View style={styles.member}>
              {member.data ? <OwnAvatar name={member.data.displayName} photo={member.data.photoAssetId} size={64} /> : <Skeleton width={64} height={64} round={32} />}
              <View style={styles.name}>
                {member.data ? (
                  <><Text variant="heading">{member.data.displayName}</Text><Text variant="meta" selectable>{member.data.email}</Text></>
                ) : member.isError ? <Text variant="meta">{message(member.error)}</Text>
                  : <><Skeleton width={150} height={20} /><Skeleton width={190} height={13} /></>}
              </View>
            </View>
            {member.data?.verified === false && (
              <View style={styles.unverified}>
                <Text>Your email isn’t verified yet. We’ll send a code to {email}.</Text>
                <Button title="Verify email" busy={sendCode.isPending} onPress={() => sendCode.mutate(email)} />
              </View>
            )}
            <Menu memberId={member.data?.id} moderator={member.data?.role === "MODERATOR"} />
            <BuddySetting />
            <Button title="Sign out" quiet busy={signOut.isPending} onPress={() => signOut.mutate()} />
          </>
        )}
      </View>
    </ScrollView>
  );
}

/** Numbers are extra here. A row still opens its screen when they don't load, and that screen explains the fault. */
function Menu({ memberId, moderator }: { memberId?: string; moderator: boolean }) {
  const counts = useCounts().data;
  const college = useCollege().data;
  const rows: [string, Href, string | undefined][] = [
    ["My listings", "/listings", counts && `${counts.published} shared`],
    ["Saved", "/saved", undefined],
    ["Pickups and reports", "/activity", undefined],
    ["Edit profile", "/profile", undefined],
    ["College", "/college", college?.status === "VERIFIED" ? "Verified" : college && "Not verified"],
  ];
  if (moderator) rows.push(["Moderation", "/moderation", undefined]);
  if (memberId) rows.unshift(["Public profile", `/members/${memberId}`, counts && count(counts.followers, "follower")]);
  return (
    <View>
      {rows.map(([label, href, detail], index) => (
        <View key={label}>
          {index > 0 && <Divider />}
          <RowLink href={href} style={styles.row} accessibilityLabel={[label, detail].filter(Boolean).join(", ")}>
            <Text variant="label" style={styles.label}>{label}</Text>
            {detail && <Text variant="meta">{detail}</Text>}
            <Icon name="forward" size={18} color={colors.muted} />
          </RowLink>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  column: { ...column, gap: space.lg, paddingVertical: space.lg },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginRight: -11 },
  member: { flexDirection: "row", alignItems: "center", gap: space.lg },
  name: { flex: 1, gap: space.xs },
  unverified: { gap: space.md },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 50 },
  label: { flex: 1 },
});
