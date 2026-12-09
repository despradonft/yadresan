import { phoneTokenHash } from "@/lib/phone-token";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isDemo } from "@/lib/supabase/demo";

/**
 * Background check-in from the Android app (mobile-shell/runners/heartbeat.js), with no browser session:
 * the random token from the last sync is the only credential. It only records "this phone is alive".
 */
export async function POST(request: NextRequest) {
  const token = /^Bearer ([A-Za-z0-9_-]{32,128})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return new NextResponse(null, { status: 401 });
  if (isDemo) return new NextResponse(null, { status: 204 });
  const { data } = await createAdminClient().from("profiles")
    .update({ app_seen_at: new Date().toISOString() }).eq("phone_token_hash", phoneTokenHash(token)).select("id");
  return new NextResponse(null, { status: data?.length ? 204 : 401 });
}
