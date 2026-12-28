import { useMutation } from "@tanstack/react-query";
import { isRunningInExpoGo } from "expo";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { StyleSheet, type TextInputInstance } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { buddyTips } from "@/features/buddy/buddy";
import { googleAuth, memberGapText } from "@/lib/config";
import { ApiError, message } from "@/lib/errors";
import { signInWithGoogle } from "@/lib/google";
import { requestPasswordReset, sendEmailCode, signIn, signUp, useSignedIn, verifyEmail } from "@/lib/session";
import { Button } from "@/ui/controls";
import { Notice, showToast } from "@/ui/feedback";
import { Field } from "@/ui/field";
import { Owl } from "@/ui/owl";
import { Failure } from "@/ui/page";
import { Text } from "@/ui/text";
import { colors, gutter, space } from "@/ui/theme";
import { useMember, useRefreshForMember } from "./session";

type Step = "sign-in" | "create" | "code" | "forgot" | "sent";

const steps: Record<Step, { title: string; action: string }> = {
  "sign-in": { title: "Welcome back", action: "Sign in" },
  create: { title: "Create your account", action: "Create account" },
  code: { title: "Verify your email", action: "Verify email" },
  forgot: { title: "Reset your password", action: "Email me a link" },
  sent: { title: "Check your inbox", action: "Back to sign in" },
};

/** The website asks for the same length. */
export const passwordLength = 12;

/** One sheet for every account step, so closing it always returns to the note that asked for a member. */
export function SignIn({ start }: { start?: string }) {
  const router = useRouter();
  const signedIn = useSignedIn();
  const member = useMember();
  const refreshForMember = useRefreshForMember();
  const emailField = useRef<TextInputInstance>(null);
  const passwordField = useRef<TextInputInstance>(null);
  const [step, setStep] = useState<Step>(start === "code" && signedIn ? "code" : start === "forgot" ? "forgot" : "sign-in");
  const [form, setForm] = useState({ name: "", email: "", password: "", code: "" });
  const email = form.email.trim() || (member.data?.email ?? "");
  const name = form.name.trim();
  const code = form.code.replace(/\s/g, "");
  const ready = step === "sent" || (email.includes("@") && {
    "sign-in": form.password !== "",
    create: name !== "" && form.password.length >= passwordLength,
    code: code !== "",
    forgot: true,
  }[step]);

  /** Does what the current step asks and answers with the step that follows. */
  async function advance(): Promise<Step | "done"> {
    switch (step) {
      case "sign-in":
        try {
          await signIn(email, form.password);
          return "done";
        } catch (error) {
          if (!(error instanceof ApiError && error.code === "EMAIL_NOT_VERIFIED")) throw error;
          await sendEmailCode(email);
          return "code";
        }
      case "create": {
        const created = await signUp(name, email, form.password);
        // The session can start before the email is verified, and this sheet may be closed right here.
        if (created.signedIn) refreshForMember();
        return !created.verified ? "code" : created.signedIn ? "done" : "sign-in";
      }
      case "code": {
        const verified = await verifyEmail(email, code);
        if (verified.signedIn) return "done";
        if (!form.password) return "sign-in";
        await signIn(email, form.password);
        return "done";
      }
      case "forgot":
        await requestPasswordReset(email, isRunningInExpoGo());
        return "sent";
      case "sent":
        return "sign-in";
    }
  }

  function finish() {
    refreshForMember();
    // A link can open this sheet with nothing under it.
    if (router.canGoBack()) router.back();
    else router.replace("/you");
  }

  const next = useMutation({
    mutationFn: advance,
    onSuccess: following => {
      if (following === "done") finish();
      else setStep(following);
    },
  });
  // Not Constants.executionEnvironment: Expo Go for SDK 58 can report "bare", and Google would return to a scheme it can't open.
  const google = useMutation({ mutationFn: () => signInWithGoogle(isRunningInExpoGo()), onMutate: () => next.reset(), onSuccess: finish });
  const resend = useMutation({
    mutationFn: () => sendEmailCode(email),
    onSuccess: () => {
      next.reset();
      setForm(current => ({ ...current, code: "" }));
      showToast("A new code is on its way.");
    },
    onError: error => showToast(message(error)),
  });

  if (memberGapText) {
    return <KeyboardAwareScrollView style={styles.screen}><Notice title="Accounts aren’t ready here" action="Keep browsing" onAction={() => router.back()}>{memberGapText}</Notice></KeyboardAwareScrollView>;
  }

  function submit() {
    if (ready && !next.isPending && !google.isPending) next.mutate();
  }

  function goTo(other: Step) {
    next.reset();
    google.reset();
    setForm({ ...form, code: "" });
    setStep(other);
  }

  const set = (field: keyof typeof form) => (value: string) => setForm(current => ({ ...current, [field]: value }));
  const { title, action } = steps[step];
  const creating = step === "create";
  const asksPassword = creating || step === "sign-in";

  return (
    <KeyboardAwareScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
      bottomOffset={56} // Leaves room for the hint under a field.
    >
      <Owl size={88} />
      <Text variant="title" accessibilityRole="header">{title}</Text>
      {step === "sign-in" && <Text variant="meta">{buddyTips.account}</Text>}
      {step === "code" && <Text>Enter the code we sent to {email}.</Text>}
      {step === "sent" && <Text>If {email} has an account, a reset link is on its way. Open it on this phone to choose a new password here.</Text>}
      {creating && (
        <Field key="name" label="Name" hint="Shown on your notes and comments" value={form.name} onChangeText={set("name")} maxLength={80} autoCapitalize="words"
          autoComplete="name" textContentType="name" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => emailField.current?.focus()} />
      )}
      {(asksPassword || step === "forgot") && (
        <Field key="email" label="Email" ref={emailField} value={form.email} onChangeText={set("email")} keyboardType="email-address"
          autoComplete="email" textContentType="username" returnKeyType={asksPassword ? "next" : "go"} submitBehavior={asksPassword ? "submit" : "blurAndSubmit"}
          onSubmitEditing={asksPassword ? () => passwordField.current?.focus() : submit} />
      )}
      {asksPassword && (
        <Field key={creating ? "new-password" : "password"} label="Password" hint={creating ? `At least ${passwordLength} characters` : undefined} ref={passwordField}
          value={form.password} onChangeText={set("password")} secureTextEntry autoComplete={creating ? "new-password" : "current-password"}
          textContentType={creating ? "newPassword" : "password"} returnKeyType="go" onSubmitEditing={submit} />
      )}
      {step === "code" && (
        <Field key="code" label="Code" value={form.code} onChangeText={set("code")} keyboardType="number-pad" autoFocus
          autoComplete="one-time-code" textContentType="oneTimeCode" returnKeyType="go" onSubmitEditing={submit} />
      )}
      <Failure error={next.error ?? google.error} />
      <Button title={action} onPress={submit} busy={next.isPending} disabled={!ready || google.isPending} />
      {asksPassword && googleAuth && <Button title="Continue with Google" quiet busy={google.isPending} disabled={next.isPending} onPress={() => google.mutate()} />}
      {step === "sign-in" && (
        <>
          <Button title="Create an account" quiet onPress={() => goTo("create")} />
          <Button title="Forgot password" quiet onPress={() => goTo("forgot")} />
        </>
      )}
      {step === "code" && <Button title="Send a new code" quiet busy={resend.isPending} disabled={!email} onPress={() => resend.mutate()} />}
      {(creating || step === "forgot" || (step === "code" && !signedIn)) && <Button title="Sign in instead" quiet onPress={() => goTo("sign-in")} />}
      {step === "code" && !signedIn && <Text variant="meta">No code? Check your spam folder. If you already had an account, sign in instead.</Text>}
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { gap: space.lg, padding: gutter, width: "100%", maxWidth: 480, alignSelf: "center" },
});
