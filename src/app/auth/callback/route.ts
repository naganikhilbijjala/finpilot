import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Only paths on this site, so the link can't be used to send people elsewhere. */
function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/dashboard";
}

/**
 * GET /auth/callback?code=…&next=/dashboard
 * Where Supabase's confirmation (and sign-in) emails land: swaps the one-time
 * code for a session cookie, then continues into the app.
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
    console.error("Email link sign-in failed:", error.message);
  }
  // The email is usually confirmed even when the link can't sign in here
  // (opened in another browser, or already used): signing in works.
  return NextResponse.redirect(new URL("/login?confirmed=1", url.origin));
}
