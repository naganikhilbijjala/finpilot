import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// Consent records for portfolio sharing. Every function takes the user id from
// a verified session (or, for the admin, from a consent row), never from a form.

const SHARES = "portfolio_shares";
const VIEWS = "portfolio_share_views";

export interface Share {
  userId: string;
  email: string;
  sharedAt: string;
}

export class SharingTableMissingError extends Error {
  constructor() {
    super("Sharing isn't set up yet. Run supabase/migrations/007_portfolio_sharing.sql in Supabase.");
  }
}

const isMissingTable = (message: string) =>
  /relation .* does not exist|schema cache|Could not find the table/i.test(message);
const fail = (error: { message: string }) => (isMissingTable(error.message) ? new SharingTableMissingError() : error);

const toShare = (r: { user_id: string; email: string; shared_at: string }): Share => ({
  userId: r.user_id,
  email: r.email,
  sharedAt: r.shared_at,
});

export async function getShare(userId: string): Promise<Share | null> {
  const { data, error } = await createAdminClient()
    .from(SHARES)
    .select("user_id, email, shared_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw fail(error);
  return data ? toShare(data) : null;
}

export async function listShares(): Promise<Share[]> {
  const { data, error } = await createAdminClient()
    .from(SHARES)
    .select("user_id, email, shared_at")
    .order("shared_at", { ascending: false });
  if (error) throw fail(error);
  return (data ?? []).map(toShare);
}

export async function startSharing(userId: string, email: string): Promise<void> {
  const { error } = await createAdminClient()
    .from(SHARES)
    .upsert({ user_id: userId, email, shared_at: new Date().toISOString() });
  if (error) throw fail(error);
}

export async function stopSharing(userId: string): Promise<void> {
  const { error } = await createAdminClient().from(SHARES).delete().eq("user_id", userId);
  if (error) throw fail(error);
}

export async function recordView(userId: string): Promise<void> {
  const { error } = await createAdminClient().from(VIEWS).insert({ user_id: userId });
  if (error) throw fail(error);
}

/** The most recent times the admin opened this user's portfolio. */
export async function recentViews(userId: string, limit = 10): Promise<string[]> {
  const { data, error } = await createAdminClient()
    .from(VIEWS)
    .select("viewed_at")
    .eq("user_id", userId)
    .order("viewed_at", { ascending: false })
    .limit(limit);
  if (error) throw fail(error);
  return (data ?? []).map((r) => r.viewed_at as string);
}
