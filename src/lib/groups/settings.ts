import "server-only";
import { cache } from "react";
import { getViewingAs } from "@/lib/sharing/viewer";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_EMERGENCY_TARGET,
  type AccountAssignment,
  type EmergencyTarget,
  type GroupKind,
} from "./groups";

export interface GroupSettings {
  assignments: AccountAssignment[];
  target: EmergencyTarget;
  /** False when the account_groups migration hasn't been applied yet. */
  available: boolean;
}

const KINDS: GroupKind[] = ["investments", "emergency", "managed"];

/**
 * Never throws: a missing table or outage means "nothing grouped yet".
 * Loaded once per request however many sections ask.
 */
export const getGroupSettings = cache(async (): Promise<GroupSettings> => {
  const fallback = { assignments: [], target: DEFAULT_EMERGENCY_TARGET, available: false };
  try {
    // A shared portfolio's own groups; otherwise the signed-in user's, through row level security.
    const shared = await getViewingAs();
    const supabase = shared ? createAdminClient() : await createClient();
    const groupsQuery = supabase.from("account_groups").select("account_id, kind, managed_for");
    const settingsQuery = supabase.from("portfolio_settings").select("emergency_monthly_expenses, emergency_months");
    const [groups, settings] = await Promise.all([
      shared ? groupsQuery.eq("user_id", shared.userId) : groupsQuery,
      (shared ? settingsQuery.eq("user_id", shared.userId) : settingsQuery).maybeSingle(),
    ]);
    if (groups.error) throw groups.error;
    if (settings.error) throw settings.error;

    const assignments = (groups.data ?? []).flatMap((r): AccountAssignment[] =>
      KINDS.includes(r.kind as GroupKind)
        ? [
            {
              accountId: r.account_id as string,
              kind: r.kind as GroupKind,
              managedFor: r.kind === "managed" ? ((r.managed_for as string | null)?.trim() ?? null) : null,
            },
          ]
        : []
    );
    const monthly = Number(settings.data?.emergency_monthly_expenses);
    const months = Number(settings.data?.emergency_months);
    return {
      assignments,
      target: {
        monthlyExpenses: Number.isFinite(monthly) && settings.data ? monthly : DEFAULT_EMERGENCY_TARGET.monthlyExpenses,
        months: Number.isFinite(months) && months > 0 ? months : DEFAULT_EMERGENCY_TARGET.months,
      },
      available: true,
    };
  } catch (err) {
    console.error("Loading account groups failed:", err);
    return fallback;
  }
});
