import type { SupabaseClient } from "@supabase/supabase-js";

export interface SessionUser {
  id: string;
  email: string | undefined;
}

/**
 * The signed-in user, from a verified access token (refreshed first if it
 * expired). With asymmetric JWT signing keys the signature is checked locally;
 * with the legacy shared secret, getClaims asks Supabase Auth on every call.
 * Checked locally, a revoked session lasts until its access token expires.
 */
export async function verifiedUser(supabase: Pick<SupabaseClient, "auth">): Promise<SessionUser | null> {
  try {
    const { data, error } = await supabase.auth.getClaims();
    if (error || !data?.claims.sub) return null;
    return { id: data.claims.sub, email: data.claims.email };
  } catch (err) {
    // getClaims throws, rather than returning an error, for an expired token.
    console.error("Verifying the session failed:", err instanceof Error ? err.message : "unknown error");
    return null;
  }
}
