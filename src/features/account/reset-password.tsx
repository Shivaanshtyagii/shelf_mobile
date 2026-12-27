import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { memberGapText } from "@/lib/config";
import { ApiError } from "@/lib/errors";
import { takeResetToken } from "@/lib/reset-link";
import { resetPassword, signOut, useSignedIn } from "@/lib/session";
import { Button } from "@/ui/controls";
import { Notice, showToast } from "@/ui/feedback";
import { Field } from "@/ui/field";
import { Failure, Page } from "@/ui/page";
import { Text } from "@/ui/text";
import { passwordLength } from "./sign-in";

/** Opened from the link in a password reset email. */
export function ResetPassword() {
  const router = useRouter();
  const signedIn = useSignedIn();
  const [token] = useState(takeResetToken);
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const save = useMutation({
    mutationFn: async () => {
      await resetPassword(token!, password);
      // Whoever is signed in here has to prove the new password too.
      if (signedIn) await signOut();
    },
    onSuccess: () => {
      showToast("Password changed. Sign in with the new one.");
      router.replace("/sign-in");
    },
  });
  const spent = !token || (save.error instanceof ApiError && save.error.code === "INVALID_TOKEN");
  const different = again !== "" && again !== password;
  const ready = password.length >= passwordLength && again === password;

  if (memberGapText) return <Page><Notice title="Accounts aren’t ready here" action="Keep browsing" onAction={() => router.replace("/")}>{memberGapText}</Notice></Page>;
  if (spent) {
    return (
      <Page>
        <Notice title="That link doesn’t work any more" action="Email me a new link" onAction={() => router.replace("/sign-in?step=forgot")}>
          Reset links work once and only for a short time.
        </Notice>
      </Page>
    );
  }
  return (
    <Page title="Choose a new password">
      <Field label="New password" hint={`At least ${passwordLength} characters`} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" maxLength={128} autoFocus />
      <Field label="New password again" value={again} onChangeText={setAgain} secureTextEntry autoComplete="new-password" textContentType="newPassword" maxLength={128}
        returnKeyType="go" onSubmitEditing={() => { if (ready && !save.isPending) save.mutate(); }} />
      {different && <Text variant="meta" accessibilityLiveRegion="polite">The two passwords are different.</Text>}
      <Failure error={save.error} />
      <Button title="Change password" busy={save.isPending} disabled={!ready} onPress={() => save.mutate()} />
    </Page>
  );
}
