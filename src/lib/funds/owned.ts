import "server-only";
import { normalizeTicker } from "@/lib/exposure/names";
import { fetchSnapshot } from "@/lib/snaptrade/snapshot";
import { hasBrokerage } from "@/lib/snaptrade/access";

/** Tickers you hold in any connected account; empty when there's no brokerage. */
export async function loadHeldTickers(): Promise<string[]> {
  if (!(await hasBrokerage())) return [];
  try {
    const { accounts } = await fetchSnapshot();
    return [...new Set(accounts.flatMap((a) => a.positions.map((p) => normalizeTicker(p.ticker))))];
  } catch (err) {
    console.error("Couldn't load your holdings for fund track records:", err instanceof Error ? err.message : err);
    return [];
  }
}
