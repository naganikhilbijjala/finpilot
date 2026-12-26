import type { AccountSnapshot } from "./types";

export interface DisconnectedBrokerage {
  institution: string;
  accountNames: string[];
  /** Oldest last sync among its accounts; null if SnapTrade didn't report one. */
  syncedAt: string | null;
}

/** Brokerages SnapTrade can no longer read: their amounts are frozen at the last sync. */
export function disconnectedBrokerages(accounts: AccountSnapshot[]): DisconnectedBrokerage[] {
  const out = new Map<string, DisconnectedBrokerage>();
  for (const { account } of accounts) {
    if (!account.disconnected) continue;
    const entry = out.get(account.institution) ?? { institution: account.institution, accountNames: [], syncedAt: null };
    entry.accountNames.push(account.name);
    const at = account.holdingsSyncedAt;
    if (at && (!entry.syncedAt || Date.parse(at) < Date.parse(entry.syncedAt))) entry.syncedAt = at;
    out.set(account.institution, entry);
  }
  return [...out.values()];
}
