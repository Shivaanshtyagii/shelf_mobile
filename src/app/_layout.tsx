// One weight per import. The package's main file would bundle all fourteen, about 3.5 MB.
import { Literata_500Medium } from "@expo-google-fonts/literata/500Medium";
import { Literata_600SemiBold } from "@expo-google-fonts/literata/600SemiBold";
import { QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { ExploreQueryProvider } from "@/features/discovery/query-context";
import { ClassifierHost } from "@/features/moderation/classifier-host";
import { clearLeftovers } from "@/lib/note-files";
import { queryClient } from "@/lib/query-client";
import { restoreSession } from "@/lib/session";
import { Toaster } from "@/ui/feedback";
import { colors, fonts } from "@/ui/theme";

void SplashScreen.preventAutoHideAsync();
clearLeftovers();

export const unstable_settings = { anchor: "(tabs)" };

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Literata_500Medium, Literata_600SemiBold });
  const [restored, setRestored] = useState(false);
  const ready = restored && (fontsLoaded || !!fontError);

  useEffect(() => { void restoreSession().then(() => setRestored(true)); }, []);
  useEffect(() => { if (ready) void SplashScreen.hideAsync(); }, [ready]);

  if (!ready) return null;
  return (
    <QueryClientProvider client={queryClient}>
      <KeyboardProvider statusBarTranslucent navigationBarTranslucent>
        <ExploreQueryProvider>
          <StatusBar style="dark" />
          <Stack screenOptions={{
            title: "", headerShadowVisible: false, headerTintColor: colors.shelf, headerBackButtonDisplayMode: "minimal",
            headerStyle: { backgroundColor: colors.paper }, headerTitleStyle: { color: colors.ink, fontFamily: fonts.serifBold, fontSize: 17 },
            contentStyle: { backgroundColor: colors.paper },
          }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="filters" options={{
              // One height only: with several, the content is laid out for the tallest and the buttons fall off screen.
              headerShown: false, presentation: "formSheet", sheetAllowedDetents: [0.85], sheetGrabberVisible: true, sheetCornerRadius: 20,
            }} />
            <Stack.Screen name="sign-in" options={{ presentation: "modal" }} />
          </Stack>
          <ClassifierHost />
          <Toaster />
        </ExploreQueryProvider>
      </KeyboardProvider>
    </QueryClientProvider>
  );
}
