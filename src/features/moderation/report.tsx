import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Keyboard } from "react-native";
import { MembersOnly } from "@/features/account/members-only";
import { ApiError } from "@/lib/errors";
import { Button } from "@/ui/controls";
import { showToast } from "@/ui/feedback";
import { Field } from "@/ui/field";
import { Failure, Page } from "@/ui/page";
import { Text } from "@/ui/text";
import { maxReason, sendReport } from "./data";

/** Tells moderators what is wrong with a note or a marketplace item. */
export function Report({ id }: { id: string }) {
  return <MembersOnly title="Report a problem" reason="Sign in to tell our moderators what’s wrong."><ReportForm id={id} /></MembersOnly>;
}

function ReportForm({ id }: { id: string }) {
  const router = useRouter();
  const client = useQueryClient();
  const [reason, setReason] = useState("");
  const report = useMutation({
    mutationFn: () => sendReport(id, reason),
    onSuccess: () => {
      Keyboard.dismiss();
      void client.invalidateQueries({ queryKey: ["reports"] });
      showToast("Reported. You can follow it under Pickups and reports.");
      if (router.canGoBack()) router.back();
      else router.replace("/activity");
    },
  });
  const repeated = report.error instanceof ApiError && report.error.code === "ALREADY_REPORTED";
  return (
    <Page title="Report a problem">
      <Text>Our moderators read every report. The person who shared this won’t see who sent it.</Text>
      <Field prose multiline label="What’s wrong?" hint="For example: copied from a book, wrong or misleading, or not suitable for students" value={reason} onChangeText={setReason} maxLength={maxReason} />
      <Failure error={report.error} />
      {repeated && <Button title="See your reports" quiet onPress={() => router.replace("/activity")} />}
      <Button title="Send report" busy={report.isPending} disabled={!reason.trim()} onPress={() => report.mutate()} />
    </Page>
  );
}
