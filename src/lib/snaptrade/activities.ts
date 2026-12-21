import "server-only";
import { memo } from "@/lib/cache/memo";
import { requireBrokerage } from "./access";
import type { SnaptradeClient } from "./client";
import { normalizeActivity } from "./normalize";
import { withRetry } from "./retry";
import type { ActivityView } from "./types";

const PAGE = 1000;
const TTL_MS = 10 * 60 * 1000;

// Normalized activities only, held in memory (never written to disk or DB).
// Concurrent requests for the same account share one fetch.
const cache = memo<ActivityView[]>(TTL_MS);

/** Forgets one user's cached activities, e.g. after they change or remove their key. */
export function forgetActivities(userId: string) {
  cache.deleteWhere((key) => key.startsWith(`${userId}:`));
}

/**
 * Read-only: all activities for one of the signed-in user's accounts,
 * oldest-first, paginated. Cached per user and account.
 */
export async function fetchActivities(accountId: string): Promise<ActivityView[]> {
  const { userId, client } = await requireBrokerage();
  return cache.get(`${userId}:${accountId}`, () => fetchActivitiesUncached(client, accountId));
}

async function fetchActivitiesUncached(snaptrade: SnaptradeClient, accountId: string): Promise<ActivityView[]> {
  const rows: ActivityView[] = [];

  for (let offset = 0; ; offset += PAGE) {
    const { data } = await withRetry(() =>
      snaptrade.accountInformation.getAccountActivities({ accountId, offset, limit: PAGE })
    );
    const page = data.data ?? [];
    for (const a of page) {
      const view = normalizeActivity(a);
      if (view) rows.push(view);
    }
    if (page.length < PAGE) break;
  }

  rows.sort((a, b) => a.date.localeCompare(b.date));
  return rows;
}
