import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { message } from "@/lib/errors";
import { resumeGoogleSignIn } from "@/lib/google";
import { Notice } from "@/ui/feedback";
import { Page } from "@/ui/page";
import { useRefreshForMember } from "./session";

/** Finishes a Google sign-in when Android closed the app while the browser was in front. */
export function GoogleReturn() {
  const router = useRouter();
  const refreshForMember = useRefreshForMember();
  const { mutate, isError, error } = useMutation({
    mutationFn: resumeGoogleSignIn,
    onSuccess: () => {
      refreshForMember();
      router.replace("/you");
    },
  });
  useEffect(() => { mutate(); }, [mutate]);

  return (
    <Page>
      {isError
        ? <Notice title="Google sign-in didn’t finish" action="Back to sign in" onAction={() => router.replace("/sign-in")}>{message(error)}</Notice>
        : <Notice title="Signing you in" />}
    </Page>
  );
}
