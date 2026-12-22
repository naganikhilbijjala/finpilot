import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// Who may view whose portfolio. A grant lets one person, by the email they sign
// in with, view one user's portfolio, read-only. Every owner id comes from a
// verified session or a grant row, never from a form.

const GRANTS = "portfolio_share_grants";
/** From the first version: a row here means "shared with the admin" (OWNER_EMAIL). */
const LEGACY = "portfolio_shares";
const VIEWS = "portfolio_share_views";

/** A portfolio someone can view. */
export interface Share {
  userId: string;
  email: string;
  sharedAt: string;
}

/** Someone an owner shares with. */
export interface Grant {
  viewerEmail: string;
  sharedAt: string;
}

export interface View {
  at: string;
  /** Null for visits logged before viewers were recorded: those were the admin's. */
  by: string | null;
}

export class SharingTableMissingError extends Error {
  constructor() {
    super("Sharing with people isn't set up yet. Run supabase/migrations/008_share_with_people.sql in Supabase.");
  }
}

const isMissingTable = (message: string) =>
  /relation .* does not exist|schema cache|Could not find the table|column .* does not exist/i.test(message);
const fail = (error: { message: string }) => (isMissingTable(error.message) ? new SharingTableMissingError() : error);

export const normalizeEmail = (email: string) => email.trim().toLowerCase();
const adminEmail = () => {
  const owner = process.env.OWNER_EMAIL?.trim();
  return owner ? normalizeEmail(owner) : null;
};

/** Moves a first-version "shared with the admin" row into a grant. Does nothing if there's none. */
async function migrateLegacy(ownerId: string): Promise<void> {
  const admin = adminEmail();
  const db = createAdminClient();
  const { data, error } = await db.from(LEGACY).select("email, shared_at").eq("user_id", ownerId).maybeSingle();
  if (error || !data) return; // The old table may be gone.
  if (admin) {
    const { error: upsertError } = await db
      .from(GRANTS)
      .upsert({ owner_id: ownerId, owner_email: data.email, viewer_email: admin, created_at: data.shared_at });
    if (upsertError) throw fail(upsertError);
  }
  await db.from(LEGACY).delete().eq("user_id", ownerId);
}

/** First-version shares with the admin that haven't been moved yet. */
async function legacySharesFor(viewerEmail: string): Promise<Share[]> {
  if (normalizeEmail(viewerEmail) !== adminEmail()) return [];
  const { data, error } = await createAdminClient().from(LEGACY).select("user_id, email, shared_at");
  if (error) return [];
  return (data ?? []).map((r) => ({ userId: r.user_id, email: r.email, sharedAt: r.shared_at }));
}

/** The people an owner shares with. */
export async function grantsByOwner(ownerId: string): Promise<Grant[]> {
  await migrateLegacy(ownerId);
  const { data, error } = await createAdminClient()
    .from(GRANTS)
    .select("viewer_email, created_at")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: true });
  if (error) throw fail(error);
  return (data ?? []).map((r) => ({ viewerEmail: r.viewer_email, sharedAt: r.created_at }));
}

/** The portfolios shared with this email. */
export async function sharesFor(viewerEmail: string): Promise<Share[]> {
  const { data, error } = await createAdminClient()
    .from(GRANTS)
    .select("owner_id, owner_email, created_at")
    .eq("viewer_email", normalizeEmail(viewerEmail))
    .order("created_at", { ascending: false });
  if (error) throw fail(error);
  const shares: Share[] = (data ?? []).map((r) => ({
    userId: r.owner_id,
    email: r.owner_email,
    sharedAt: r.created_at,
  }));
  const seen = new Set(shares.map((s) => s.userId));
  return [...shares, ...(await legacySharesFor(viewerEmail)).filter((s) => !seen.has(s.userId))];
}

/** The owner's portfolio, if they share it with this email; otherwise null. */
export async function findShare(ownerId: string, viewerEmail: string): Promise<Share | null> {
  const { data, error } = await createAdminClient()
    .from(GRANTS)
    .select("owner_id, owner_email, created_at")
    .eq("owner_id", ownerId)
    .eq("viewer_email", normalizeEmail(viewerEmail))
    .maybeSingle();
  if (error) throw fail(error);
  if (data) return { userId: data.owner_id, email: data.owner_email, sharedAt: data.created_at };
  return (await legacySharesFor(viewerEmail)).find((s) => s.userId === ownerId) ?? null;
}

export async function addGrant(ownerId: string, ownerEmail: string, viewerEmail: string): Promise<void> {
  const { error } = await createAdminClient()
    .from(GRANTS)
    .upsert({
      owner_id: ownerId,
      owner_email: ownerEmail,
      viewer_email: normalizeEmail(viewerEmail),
      created_at: new Date().toISOString(),
    });
  if (error) throw fail(error);
}

export async function removeGrant(ownerId: string, viewerEmail: string): Promise<void> {
  const { error } = await createAdminClient()
    .from(GRANTS)
    .delete()
    .eq("owner_id", ownerId)
    .eq("viewer_email", normalizeEmail(viewerEmail));
  if (error) throw fail(error);
}

export async function recordView(ownerId: string, viewerEmail: string): Promise<void> {
  const { error } = await createAdminClient()
    .from(VIEWS)
    .insert({ user_id: ownerId, viewer_email: normalizeEmail(viewerEmail) });
  if (error) throw fail(error);
}

/** The most recent times anyone opened this owner's portfolio. */
export async function recentViews(ownerId: string, limit = 15): Promise<View[]> {
  const { data, error } = await createAdminClient()
    .from(VIEWS)
    .select("viewed_at, viewer_email")
    .eq("user_id", ownerId)
    .order("viewed_at", { ascending: false })
    .limit(limit);
  if (error) throw fail(error);
  return (data ?? []).map((r) => ({ at: r.viewed_at as string, by: (r.viewer_email as string | null) ?? null }));
}
