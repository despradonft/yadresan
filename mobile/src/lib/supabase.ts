import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { AppState, Platform } from "react-native";
import { SUPABASE_KEY, SUPABASE_URL } from "./config";
import { demoSupabase } from "./demo";

export const supabase = __DEV__ && process.env.EXPO_PUBLIC_DEMO === "1" ? demoSupabase() : createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    storage: Platform.OS === "web" ? undefined : AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    // no deep-link sign-in: email sign-in uses the 6-digit code
    detectSessionInUrl: false,
  },
});

// refresh tokens only while the app is in front (Supabase's guidance for React Native)
if (Platform.OS !== "web") {
  AppState.addEventListener("change", (s) => (s === "active" ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh()));
}
