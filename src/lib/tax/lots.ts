// Tax lots rebuilt from an account's transaction history, first in, first out
// (the default most US brokers use). Used to split an unrealized loss into
// short and long term, and to total gains already realized this year.

import type { ActivityView } from "@/lib/snaptrade/types";

export interface Lot {
  /** Acquisition date, YYYY-MM-DD. */
  date: string;
  units: number;
  /** Total cost of the units still held. */
  cost: number;
}

export interface RealizedSale {
  date: string;
  proceeds: number;
  cost: number;
  term: "short" | "long";
}

export interface LotHistory {
  lots: Lot[];
  realized: RealizedSale[];
  /** False when a sale needed more shares than the history shows (transfers in, missing history). */
  complete: boolean;
}

const EPS = 1e-6;

/** Long term means held more than one year: sold after the first anniversary of the purchase. */
export function isLongTerm(bought: string, sold: string): boolean {
  const [y, m, d] = bought.split("-").map(Number);
  const anniversary = `${String(y + 1).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return sold > anniversary;
}

const isBuy = (a: ActivityView) => a.type === "BUY" || a.type === "REI";

/**
 * FIFO lots for one ticker in one account. Option trades are left out.
 * `splitFactor(date)` converts shares recorded on that date to today's share
 * basis (brokers keep older trades in pre-split shares); default 1.
 */
export function fifoLots(
  activities: ActivityView[],
  ticker: string,
  splitFactor: (date: string) => number = () => 1
): LotHistory {
  const lots: Lot[] = [];
  const realized: RealizedSale[] = [];
  let complete = true;
  const rows = activities
    .filter((a) => a.ticker === ticker && !a.isOption && (isBuy(a) || a.type === "SELL"))
    .sort((a, b) => a.date.localeCompare(b.date));

  for (const a of rows) {
    const date = a.date.slice(0, 10);
    const recorded = Math.abs(a.units ?? 0);
    if (recorded < EPS) continue;
    const amount = Math.abs(a.amount ?? 0) || recorded * Math.abs(a.price ?? 0);
    const units = recorded * splitFactor(date);
    if (isBuy(a)) {
      lots.push({ date, units, cost: amount });
      continue;
    }
    // A sale: use up the oldest lots first.
    let left = units;
    const pricePerUnit = amount / units;
    while (left > EPS && lots.length > 0) {
      const lot = lots[0];
      const take = Math.min(left, lot.units);
      const cost = (lot.cost * take) / lot.units;
      realized.push({ date, proceeds: pricePerUnit * take, cost, term: isLongTerm(lot.date, date) ? "long" : "short" });
      lot.units -= take;
      lot.cost -= cost;
      left -= take;
      if (lot.units <= EPS) lots.shift();
    }
    if (left > EPS) complete = false;
  }
  return { lots, realized, complete };
}

/**
 * Lines the rebuilt lots up with what the broker reports today. Share counts
 * can differ by a split (brokers record older buys in pre-split shares), so a
 * clean split ratio is allowed; anything else means the history is incomplete.
 * Returns the lots in today's share basis, or null if they don't reconcile.
 */
export function reconcileLots(lots: Lot[], units: number, costBasis: number | null): Lot[] | null {
  const held = lots.reduce((s, l) => s + l.units, 0);
  const cost = lots.reduce((s, l) => s + l.cost, 0);
  if (held <= EPS || units <= EPS) return null;
  const ratio = units / held;
  const near = (x: number) => Math.abs(ratio - x) / x < 0.02;
  const splitLike = near(1) || [2, 3, 4, 5, 8, 10, 15, 20, 25, 50].some((k) => near(k) || near(1 / k)) || near(3 / 2);
  if (!splitLike) return null;
  if (costBasis !== null && costBasis > 0 && Math.abs(cost - costBasis) / costBasis > 0.03) return null;
  return lots.map((l) => ({ ...l, units: l.units * ratio }));
}
