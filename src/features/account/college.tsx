import { useMutation } from "@tanstack/react-query";
import { File } from "expo-file-system";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, View } from "react-native";
import { api } from "@/lib/api";
import { pickDocument } from "@/lib/pick-files";
import { attachmentTypes, sendForm } from "@/lib/uploads";
import { Button } from "@/ui/controls";
import { Notice, showToast } from "@/ui/feedback";
import { Field } from "@/ui/field";
import { Failure, Loading, Page } from "@/ui/page";
import { Text } from "@/ui/text";
import { useCollege, useRefreshCollege, type CollegeStatus } from "./college-data";
import { MembersOnly } from "./members-only";

const endpoint = "/account/college-verification";
const proofLimit = 5 * 1024 ** 2;

export function College() {
  return <MembersOnly title="Verify your college" reason="Sign in first, then verify that you study there."><Verification /></MembersOnly>;
}

function Verification() {
  const router = useRouter();
  const college = useCollege();
  if (!college.data) return <Page title="Verify your college"><Loading query={college} title="Your college didn’t load" /></Page>;
  if (!college.data.code) {
    return <Page title="Verify your college"><Notice title="Add your college first" action="Edit profile" onAction={() => router.push("/profile")}>Choose it from the list in your profile, then come back here.</Notice></Page>;
  }
  return college.data.status === "VERIFIED" ? <Verified state={college.data} /> : <Prove state={college.data} />;
}

function Verified({ state }: { state: CollegeStatus }) {
  const refresh = useRefreshCollege();
  const reset = useMutation({ mutationFn: () => api(endpoint, { method: "DELETE" }), onSettled: refresh });
  return (
    <Page title="Verified student">
      <Text>{state.college}</Text>
      <Failure error={reset.error} />
      <Button title="Reset verification" quiet busy={reset.isPending} onPress={() => Alert.alert("Reset verification?", "You’ll need to verify again before you can share on campus.", [
        { text: "Keep it", style: "cancel" }, { text: "Reset", style: "destructive", onPress: () => reset.mutate() },
      ])} />
    </Page>
  );
}

function Prove({ state }: { state: CollegeStatus }) {
  const refresh = useRefreshCollege();
  const [email, setEmail] = useState(state.suggestedEmail ?? "");
  const [code, setCode] = useState("");
  const send = useMutation({ mutationFn: () => api(endpoint + "/email", { method: "POST", body: { email: email.trim() } }), onSuccess: () => setCode("") });
  const confirm = useMutation({
    mutationFn: () => api(endpoint + "/confirm", { method: "POST", body: { otp: code } }),
    onSuccess: () => { showToast("You’re verified."); refresh(); },
  });
  const proof = useMutation({
    mutationFn: async () => {
      const file = await pickDocument(attachmentTypes, proofLimit);
      if (!file) return false;
      const source = new File(file.uri);
      try {
        await sendForm(endpoint + "/proof", source, file, {});
      } finally {
        // An ID card has no business staying in the cache.
        if (source.exists) source.delete();
      }
      return true;
    },
    onSuccess: sent => { if (sent) refresh(); },
  });
  return (
    <Page title="Verify your college">
      <Text>{state.college}</Text>
      {state.status === "REJECTED" && <Text accessibilityRole="alert">{state.reason || "That proof wasn’t accepted. Try again with a current one."}</Text>}
      {!send.isSuccess ? (
        <>
          <Field label="College email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" maxLength={254} />
          <Failure error={send.error} />
          <Button title="Send code" busy={send.isPending} disabled={!email.includes("@")} onPress={() => send.mutate()} />
        </>
      ) : (
        <>
          <Text>Check your college inbox. The code works for 10 minutes.</Text>
          <Field label="Six-digit code" value={code} onChangeText={value => setCode(value.replace(/\D/g, ""))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} />
          <Failure error={confirm.error} />
          <Button title="Confirm code" busy={confirm.isPending} disabled={code.length !== 6} onPress={() => confirm.mutate()} />
          <Button title="Use another email or get a new code" quiet onPress={() => { send.reset(); confirm.reset(); }} />
        </>
      )}
      {state.studentIdAvailable && (
        <View style={{ gap: 12 }}>
          <Text variant="heading" accessibilityRole="header">No college email?</Text>
          <Text variant="meta">Use your ID card instead: PDF, JPEG or PNG, up to 5 MB. Google’s Gemini compares it with the name and college in your profile. ShelfHub doesn’t keep the card.</Text>
          <Failure error={proof.error} />
          <Button title="Choose your ID card" quiet busy={proof.isPending} onPress={() => proof.mutate()} />
        </View>
      )}
    </Page>
  );
}
