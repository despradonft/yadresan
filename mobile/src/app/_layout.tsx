import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { syncReminders, useNotificationRoutes } from "~/lib/reminders";
import { SessionProvider, useSession } from "~/lib/session";
import { font, useColors } from "~/theme";
import { Loading } from "~/ui";

// native apps are right-to-left through the expo-localization plugin; the web preview needs it on the page
if (Platform.OS === "web" && typeof document !== "undefined") Object.assign(document.documentElement, { dir: "rtl", lang: "fa" });

function Gate() {
  const { session, ready } = useSession();
  const c = useColors();
  useNotificationRoutes(ready && !!session);
  // keep the phone's alarms current each time the app opens signed in (asks for permission only in settings)
  const uid = session?.user.id;
  useEffect(() => { if (uid) syncReminders().catch(() => {}); }, [uid]);
  if (!ready) return <Loading />;
  return (
    <Stack screenOptions={{
      headerTitleStyle: { fontFamily: font.bold, fontSize: 16 }, headerTitleAlign: "center", headerStyle: { backgroundColor: c.bg }, headerTintColor: c.text,
      headerBackButtonDisplayMode: "minimal", contentStyle: { backgroundColor: c.bg }, headerShadowVisible: false,
    }}>
      {/* signed out, only the login screen exists; signing in or out moves between the two groups */}
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="contact/[id]" options={{ title: "" }} />
        <Stack.Screen name="contact/edit" options={{ title: "", presentation: "modal" }} />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const [loaded] = useFonts({
    [font.regular]: require("../../assets/fonts/Vazirmatn-Regular.ttf"),
    [font.medium]: require("../../assets/fonts/Vazirmatn-Medium.ttf"),
    [font.bold]: require("../../assets/fonts/Vazirmatn-Bold.ttf"),
    [font.black]: require("../../assets/fonts/Vazirmatn-ExtraBold.ttf"),
    [font.display]: require("../../assets/fonts/Lalezar-Regular.ttf"),
  });
  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      {loaded ? <SessionProvider><Gate /></SessionProvider> : <Loading />}
    </SafeAreaProvider>
  );
}
