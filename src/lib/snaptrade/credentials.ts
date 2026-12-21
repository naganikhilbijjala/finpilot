import "server-only";
import { open, seal } from "@/lib/crypto/sealed";
import { createAdminClient } from "@/lib/supabase/admin";
import type { SnaptradeKey } from "./client";

// Users' SnapTrade keys, encrypted before they reach the database. Only the
// server reads this table (RLS on, no policies), and only for the signed-in
// user: every function takes the user id from the caller's verified session.

const TABLE = "brokerage_credentials";
/** Binds each sealed key to its owner, so a row's ciphertext only opens for that user. */
const context = (userId: string) => `brokerage_credentials:${userId}`;

export interface SavedKey {
  key: SnaptradeKey;
  /** Last 4 characters of the client ID, safe to show. */
  hint: string;
  updatedAt: string;
}

export class MissingTableError extends Error {
  constructor() {
    super("The brokerage_credentials table doesn't exist yet. Run supabase/migrations/006_brokerage_credentials.sql in Supabase.");
  }
}

const isMissingTable = (message: string) => /relation .* does not exist|schema cache|Could not find the table/i.test(message);

export async function readSavedKey(userId: string): Promise<SavedKey | null> {
  const { data, error } = await createAdminClient()
    .from(TABLE)
    .select("sealed, client_id_hint, updated_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw isMissingTable(error.message) ? new MissingTableError() : error;
  if (!data) return null;
  const key = JSON.parse(open(data.sealed as string, context(userId))) as SnaptradeKey;
  return { key, hint: data.client_id_hint as string, updatedAt: data.updated_at as string };
}

export async function saveKey(userId: string, key: SnaptradeKey): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await createAdminClient()
    .from(TABLE)
    .upsert({
      user_id: userId,
      sealed: seal(JSON.stringify(key), context(userId)),
      client_id_hint: key.clientId.slice(-4),
      updated_at: now,
    });
  if (error) throw isMissingTable(error.message) ? new MissingTableError() : error;
}

export async function deleteKey(userId: string): Promise<void> {
  const { error } = await createAdminClient().from(TABLE).delete().eq("user_id", userId);
  if (error) throw isMissingTable(error.message) ? new MissingTableError() : error;
}
