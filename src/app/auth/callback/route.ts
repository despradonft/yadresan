import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Exchanges the PKCE code from email confirmation / magic links for a session. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // first sign-in by link: set up the profile first, as the phone flow does
      const { data: profile } = await supabase.from("profiles").select("display_name").maybeSingle();
      return NextResponse.redirect(`${origin}${profile?.display_name ? "/dashboard" : "/welcome"}`);
    }
  }
  // expired or already-used link: the login page says so
  return NextResponse.redirect(`${origin}/login?error=link`);
}
