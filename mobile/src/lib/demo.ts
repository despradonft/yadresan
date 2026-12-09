// Development only (EXPO_PUBLIC_DEMO=1): the website's in-memory demo data, so every screen can be tried without an account.
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { demoClient } from "@/lib/supabase/demo";

export function demoSupabase(): SupabaseClient {
  const c = demoClient();
  let session: Session | null = null;
  const listeners = new Set<(e: string, s: Session | null) => void>();
  const set = (s: Session | null) => { session = s; listeners.forEach((l) => l(s ? "SIGNED_IN" : "SIGNED_OUT", s)); return Promise.resolve({ data: { session: s, user: s?.user ?? null }, error: null }); };
  const fake = { access_token: "demo", user: { id: "00000000-0000-4000-8000-000000000001", email: "demo@example.com" } } as Session;
  return {
    ...c,
    auth: {
      ...c.auth,
      getSession: () => Promise.resolve({ data: { session }, error: null }),
      onAuthStateChange: (fn: (e: string, s: Session | null) => void) => { listeners.add(fn); return { data: { subscription: { unsubscribe: () => listeners.delete(fn) } } }; },
      signInWithPassword: () => set(fake),
      verifyOtp: ({ token }: { token: string }) => (token === "123456" ? set(fake) : Promise.resolve({ data: null, error: { message: "invalid code" } })),
      signOut: () => set(null),
    },
  } as unknown as SupabaseClient;
}
