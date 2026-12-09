// Services take any SupabaseClient (browser, server, Expo) — no Next.js imports in this folder.
import type { SupabaseClient } from "@supabase/supabase-js";

export type Db = SupabaseClient;

/** Throws the Supabase error so callers can rely on data being present. */
export function must<T>(res: { data: T | null; error: { message: string; code?: string } | null }): T {
  if (res.error) throw Object.assign(new Error(res.error.message), { code: res.error.code });
  return res.data as T;
}

/**
 * Storage links served from the app's own domain (/storage/… is rewritten to Supabase in next.config.ts), so the
 * browser and the phone app only ever reach one address. Absolute Supabase links stay as they are elsewhere (Expo).
 */
export function viaApp(url: string): string {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return base && url.startsWith(`${base}/storage/v1/`) ? `/storage/${url.slice(base.length + "/storage/v1/".length)}` : url;
}
