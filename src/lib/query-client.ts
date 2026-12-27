import { focusManager, onlineManager, QueryClient } from "@tanstack/react-query";
import * as Network from "expo-network";
import { AppState } from "react-native";
import { showToast } from "@/ui/feedback";
import { ApiError, Cancelled } from "./errors";
import { clearPrivateFiles } from "./note-files";
import { onSessionEnd } from "./session";

// Kept out of the root layout, where every hot reload would replace the cache under mounted screens.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Generous, so moving around the app does not keep waking the database.
      staleTime: 5 * 60_000,
      retry: (failures, error) => failures < 2 && !(error instanceof Cancelled) && !(error instanceof ApiError && error.status < 500),
    },
    // Fail at once when offline. A like or a comment that waits and arrives hours later would be a surprise.
    mutations: { networkMode: "always", retry: false },
  },
});

AppState.addEventListener("change", state => focusManager.setFocused(state === "active"));

// Queries wait while the phone is offline and continue when it is back.
onlineManager.setEventListener(setOnline => {
  const subscription = Network.addNetworkStateListener(state => setOnline(state.isConnected !== false));
  return () => subscription.remove();
});

onSessionEnd(reason => {
  // Screens on show reload as a guest. Everything else the member could see is dropped.
  queryClient.removeQueries({ type: "inactive" });
  void queryClient.resetQueries();
  try {
    clearPrivateFiles();
  } catch {
    showToast("Some downloaded files couldn’t be removed from this phone.");
  }
  if (reason === "expired") showToast("Your session ended. Sign in again to continue.");
});
