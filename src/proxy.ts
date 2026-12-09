import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isDemo } from "@/lib/supabase/demo";

// /w and /r are the wish-wall links friends and the birthday person open without an account.
const PUBLIC_PATHS = ["/login", "/auth", "/licenses", "/privacy", "/offline", "/w", "/r"];

/** Refreshes the Supabase session cookie and keeps signed-out users on public pages. */
export async function proxy(request: NextRequest) {
  if (isDemo) return NextResponse.next({ request }); // demo: always signed in; /login stays open to try the phone flow
  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list) {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });

  // getClaims checks the ES256 token signature locally (cached JWKS) and refreshes an expired session;
  // getUser asked Supabase Auth over the network on every request
  const { data } = await supabase.auth.getClaims();
  const signedIn = !!data?.claims?.sub;
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));

  if (!signedIn && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  if (signedIn && path === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|api/|storage/|sw.js|manifest.webmanifest|icons/|fonts/|favicon.ico|.*\\.(?:png|svg|jpg|webp|woff2|ttf)$).*)"],
};
