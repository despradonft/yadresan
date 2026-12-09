import { createClient } from "@supabase/supabase-js";
import { phonePlan } from "@/lib/phone-plan";
import { createAdminClient } from "@/lib/supabase/admin";
import { isDemo } from "@/lib/supabase/demo";

/**
 * The native app's reminder list (same planner and bookkeeping as the web shell's phoneRemindersAction).
 * The app has no cookies: it sends its Supabase access token, and every query runs as that user under RLS.
 */
async function asUser(req: Request) {
  const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return null;
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.auth.getClaims(token);
  return error || !data?.claims?.sub ? null : { supabase, userId: data.claims.sub };
}
const unauthorized = () => Response.json({ error: "unauthorized" }, { status: 401 });

export async function GET(req: Request) {
  const me = await asUser(req);
  if (!me) return unauthorized();
  const platform = new URL(req.url).searchParams.get("platform") ?? "ios";
  return Response.json(await phonePlan(me.supabase, me.userId, platform), { headers: { "Cache-Control": "no-store" } });
}

/** The phone shows nothing any more (logged out, notifications off): the scheduler emails everything again. */
export async function DELETE(req: Request) {
  const me = await asUser(req);
  if (!me) return unauthorized();
  if (!isDemo) await createAdminClient().from("profiles").update({ app_alarms_until: null, phone_token_hash: null }).eq("id", me.userId);
  return new Response(null, { status: 204 });
}
