import "server-only";
import { createClient } from "@supabase/supabase-js";
import { demoClient, isDemo } from "./demo";

/**
 * Service-role client for the few server steps the user must not be able to do themselves
 * (marking a payment paid). Never import this into client code.
 */
export function createAdminClient() {
  if (isDemo) return demoClient() as unknown as ReturnType<typeof createClient>;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY not set");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
