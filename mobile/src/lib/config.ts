import Constants from "expo-constants";

const extra = Constants.expoConfig?.extra as { supabaseUrl: string; supabaseKey: string; webUrl: string };
export const SUPABASE_URL = extra.supabaseUrl;
export const SUPABASE_KEY = extra.supabaseKey;
/** The website: API routes and the screens not rebuilt natively yet (cards, wish walls, templates). */
export const WEB_URL = extra.webUrl;
