// Realized gains (from sales, matched to purchases first in, first out) and
// dividends, per holding and in total. Complements the unrealized gain on
// positions still held: together they're the total gain on your investing.

import type { Split } from "@/lib/market/parse";
import { optionHistories } from "@/lib/options/history";
import { fifoLots } from "@/lib/tax/lots";
import type { ActivityView } from "@/lib/snaptrade/types";

export interface RealizedByTicker {
  /** For options, the underlying stock (all its contracts together). */
  ticker: string;
  kind: "stock" | "option";
  /** Option positions closed (sold, bought back, expired, assigned or exercised), counted per matched opening trade. */
  closedTrades: number;
  /** Sales proceeds minus the cost of the shares sold. */
  realized: number;
  realizedThisYear: number;
  dividends: number;
  dividendsThisYear: number;
  /** Proceeds of the sales counted, for context. */
  proceeds: number;
  lastSale: string | null;
  /** Some shares sold had no matching purchase in the history (transferred in, or history too short). */
  unmatched: boolean;
}

export interface RealizedSummary {
  /** Stocks and options together. */
  realized: number;
  realizedThisYear: number;
  optionsRealized: number;
  optionsRealizedThisYear: number;
  dividends: number;
  dividendsThisYear: number;
  rows: RealizedByTicker[];
  /** Tickers with sales that couldn't be fully matched to purchases. */
  unmatched: string[];
  /**
   * Holdings that are gone from the account while the history still shows
   * shares bought and not sold: almost always a sale the brokerage hasn't
   * reported yet (they arrive about a day later), rarely shares moved out.
   * Their gain or loss is missing from the totals until the sale shows up.
   */
  unreported: { ticker: string; accountName: string | null; cost: number }[];
  /** Date of the newest transaction in the history, YYYY-MM-DD, or null. */
  through: string | null;
}

export interface RealizedAccountInput {
  name?: string;
  activities: ActivityView[];
  /** Today's holdings; without them, unreported sales can't be spotted. */
  positions?: { ticker: string; units: number | null }[];
}

const splitFactorFor = (splits: Split[] | undefined) => (date: string) =>
  (splits ?? []).filter((s) => s.date > date).reduce((m, s) => m * s.factor, 1);

/**
 * Lots are matched within each account (that's how brokers report them).
 * `isCash` filters out money-market sweep funds, whose "sales" are just cash moves.
 */
export function summarizeRealized(
  accounts: RealizedAccountInput[],
  splits: Map<string, Split[]>,
  year: string,
  isCash: (ticker: string) => boolean = () => false,
): RealizedSummary {
  const rows = new Map<string, RealizedByTicker>();
  const row = (ticker: string, kind: RealizedByTicker["kind"] = "stock") => {
    const key = `${kind}:${ticker}`;
    let r = rows.get(key);
    if (!r) {
      r = {
        ticker,
        kind,
        closedTrades: 0,
        realized: 0,
        realizedThisYear: 0,
        dividends: 0,
        dividendsThisYear: 0,
        proceeds: 0,
        lastSale: null,
        unmatched: false,
      };
      rows.set(key, r);
    }
    return r;
  };

  const unreported: RealizedSummary["unreported"] = [];
  let through: string | null = null;
  for (const { name, activities, positions } of accounts) {
    for (const a of activities) {
      const d = a.date.slice(0, 10);
      if (!through || d > through) through = d;
    }
    if (positions) {
      const held = new Set(positions.filter((p) => Math.abs(p.units ?? 0) > 1e-6).map((p) => p.ticker));
      const bought = new Set(
        activities
          .filter((a) => (a.type === "BUY" || a.type === "REI") && a.ticker && !a.isOption && !isCash(a.ticker))
          .map((a) => a.ticker as string),
      );
      for (const ticker of bought) {
        if (held.has(ticker)) continue;
        const left = fifoLots(activities, ticker).lots;
        const units = left.reduce((s, l) => s + l.units, 0);
        const cost = left.reduce((s, l) => s + l.cost, 0);
        if (units > 1e-4 && cost >= 1) unreported.push({ ticker, accountName: name ?? null, cost });
      }
    }
  }

  for (const { activities } of accounts) {
    const sold = new Set<string>();
    for (const a of activities) {
      if (!a.ticker || a.isOption || isCash(a.ticker)) continue;
      if (a.type === "SELL") sold.add(a.ticker);
      if (a.type === "DIVIDEND" && a.amount) {
        const r = row(a.ticker);
        r.dividends += a.amount;
        if (a.date.startsWith(year)) r.dividendsThisYear += a.amount;
      }
    }
    for (const h of optionHistories(activities).values()) {
      if (h.closes.length === 0 && !h.unmatched) continue;
      const r = row(h.info.underlying ?? h.info.symbol, "option");
      if (h.unmatched) r.unmatched = true;
      for (const c of h.closes) {
        r.realized += c.gain;
        r.closedTrades++;
        if (c.date.startsWith(year)) r.realizedThisYear += c.gain;
        if (!r.lastSale || c.date > r.lastSale) r.lastSale = c.date;
      }
    }
    for (const ticker of sold) {
      const history = fifoLots(activities, ticker, splitFactorFor(splits.get(ticker)));
      const r = row(ticker);
      if (!history.complete) r.unmatched = true;
      for (const sale of history.realized) {
        const gain = sale.proceeds - sale.cost;
        r.realized += gain;
        r.proceeds += sale.proceeds;
        if (sale.date.startsWith(year)) r.realizedThisYear += gain;
        if (!r.lastSale || sale.date > r.lastSale) r.lastSale = sale.date;
      }
    }
  }

  const list = [...rows.values()].sort(
    (a, b) => Math.abs(b.realized + b.dividends) - Math.abs(a.realized + a.dividends),
  );
  const sum = (k: keyof Pick<RealizedByTicker, "realized" | "realizedThisYear" | "dividends" | "dividendsThisYear">) =>
    list.reduce((s, r) => s + r[k], 0);
  const options = list.filter((r) => r.kind === "option");
  return {
    realized: sum("realized"),
    realizedThisYear: sum("realizedThisYear"),
    optionsRealized: options.reduce((s, r) => s + r.realized, 0),
    optionsRealizedThisYear: options.reduce((s, r) => s + r.realizedThisYear, 0),
    dividends: sum("dividends"),
    dividendsThisYear: sum("dividendsThisYear"),
    rows: list,
    unmatched: list.filter((r) => r.unmatched).map((r) => (r.kind === "option" ? `${r.ticker} options` : r.ticker)),
    unreported: unreported.sort((a, b) => b.cost - a.cost),
    through,
  };
}
