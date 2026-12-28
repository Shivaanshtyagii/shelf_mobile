import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "@/lib/api";
import { ApiError } from "@/lib/errors";
import { Button, Chip } from "@/ui/controls";
import { showToast } from "@/ui/feedback";
import { Field } from "@/ui/field";
import { Failure } from "@/ui/page";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";
import { maxReason } from "./data";

export const queueKey = ["moderation"];

/** One moderator decision. `body` turns the choice and the words into what this address takes. */
export function DecisionForm<T extends string>({ path, options, body, reasonLabel = "Reason for the decision", needsReason = true, maxLength = maxReason, warning }: {
  path: string; options: Record<T, string>; body: (choice: T, reason: string) => unknown;
  /** Without a label there is nothing to write. */
  reasonLabel?: string | null; needsReason?: boolean; maxLength?: number; warning?: string;
}) {
  const client = useQueryClient();
  const choices = Object.keys(options) as T[];
  const [choice, setChoice] = useState<T | "">(choices.length === 1 ? choices[0] : "");
  const [reason, setReason] = useState("");
  const decide = useMutation({
    mutationFn: async () => {
      try {
        await api(path, { method: "POST", body: body(choice as T, reason.trim()) });
      } catch (error) {
        // Someone else decided first, or the member edited it meanwhile. The refreshed queue shows what is left.
        if (error instanceof ApiError && error.status === 409) showToast(error.message);
        throw error;
      }
    },
    onSuccess: () => {
      showToast("Decision saved.");
      for (const queryKey of [["explore"], ["campus"], ["note"]]) void client.invalidateQueries({ queryKey });
    },
    onSettled: (_data, error) => {
      if (!error || (error instanceof ApiError && [404, 409].includes(error.status))) return client.invalidateQueries({ queryKey: queueKey });
    },
  });
  return (
    <View style={styles.form}>
      {warning && <Text variant="meta">{warning}</Text>}
      {choices.length > 1 && (
        <View style={styles.choices}>
          {choices.map(option => <Chip key={option} label={options[option]} selected={choice === option} onPress={() => setChoice(option)} />)}
        </View>
      )}
      {choice !== "" && (
        <>
          {reasonLabel && <Field prose={needsReason} multiline={needsReason} label={reasonLabel} value={reason} onChangeText={setReason} maxLength={maxLength} />}
          <Failure error={decide.error} />
          <Button title={choices.length > 1 ? "Save decision" : options[choice]} busy={decide.isPending} disabled={needsReason && !reason.trim()} onPress={() => decide.mutate()} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.md },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
