import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { demoClient, isDemo } from "./demo";

export async function createClient() {
  if (isDemo) return demoClient() as unknown as ReturnType<typeof createServerClient>;
  const cookieStore = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) cookieStore.set(name, value, options);
        } catch {
          // Called from a Server Component: the proxy refreshes the session instead.
        }
      },
    },
  });
}

/** Signed-in user + client for the current request; redirects to /login otherwise. */
export const requireUser = cache(async () => {
  const supabase = await createClient();
  // verified locally from the signed token (see proxy.ts): no Auth round trip per page.
  // A signed-out session stays valid until its token expires (jwt_expiry, 1 hour).
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) redirect("/login");
  return { supabase, user: { id: data.claims.sub, email: data.claims.email } };
});
