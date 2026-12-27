import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { api } from "@/lib/api";
import { signOut, useSignedIn } from "@/lib/session";
import { showToast } from "@/ui/feedback";

export type Member = { id: string; email: string; displayName: string; verified: boolean; role: "MEMBER" | "MODERATOR"; photoAssetId?: string | null };

export function useMember() {
  return useQuery({
    queryKey: ["member"], enabled: useSignedIn(),
    queryFn: ({ signal }) => api<Member>("/auth/me", { signal }),
  });
}

/** Call after signing in or verifying, so every screen reloads for the current member. */
export function useRefreshForMember() {
  const client = useQueryClient();
  return () => {
    void client.resetQueries({ queryKey: ["member"] });
    // Likes, bookmarks and ownership depend on who is looking.
    void client.invalidateQueries();
  };
}

/** Private data goes in lib/query-client.ts, which also covers sessions that end on the server. */
export function useSignOut() {
  return useMutation({
    mutationFn: signOut,
    onSuccess: ({ revoked }) => {
      if (!revoked) showToast("Signed out on this phone. ShelfHub couldn’t be reached to end the session there.");
    },
  });
}

/** Wraps an action so that guests are asked to sign in instead. */
export function useMemberAction() {
  const signedIn = useSignedIn();
  const router = useRouter();
  return (action: () => void) => {
    if (signedIn) action();
    else router.push("/sign-in");
  };
}
