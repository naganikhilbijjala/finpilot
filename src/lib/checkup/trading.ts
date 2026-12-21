// "Did my trading help?" For the last 1 and 3 years: your actual
// time-weighted return, against the portfolio you held at the start of the
// period left completely alone (same shares, same cash, dividends
// reinvested). The gap is what every buy and sell since then added or cost.
// Time-weighted, so deposits and withdrawals don't distort either side.

import type { PriceHistory } from "@/lib/market/parse";
import { isCashLikeTicker } from "@/lib/snaptrade/aggregate";
import type { ActivityView } from "@/lib/snaptrade/types";
import { yearsBefore } from "@/lib/investors/clone";
import { holdingsOn } from "@/lib/returns/series";

export const TRADING_WINDOWS = [1, 3] as const;
/** Below this, a percentage comparison means little. */
const MIN_START_VALUE = 100;

export interface TradingAccount {
  activities: ActivityView[];
}

export interface TradingWindow {
  years: number;
  from: string;
  to: string;
  /** Your time-weighted return over the window, decimal. */
  actual: number;
  /** The start-of-window portfolio, untouched. */
  untouched: number;
  /** S&P 500 (SPY) total return, for context. */
  bench: number;
  /** actual - untouched, per year (decimal). Positive: your trades helped. */
  edgePerYear: number;
  /** Rough dollar effect: the gap applied to what you had at the start. */
  dollars: number;
  startValue: number;
  trades: number;
  /** Money moved by buys and sells. */
  traded: number;
}

export interface TradingCheck {
  windows: TradingWindow[];
  /** Holdings at a window start that had no price history, so were left out. */
  unpriced: string[];
}

const annualise = (r: number, years: number) => (1 + r) ** (1 / years) - 1;

function priceOn(history: PriceHistory | undefined, date: string): { close: number; adj: number } | null {
  if (!history) return null;
  let found = null;
  for (const p of history.points) {
    if (p.date > date) break;
    found = p;
  }
  return found ? { close: found.close, adj: found.adjclose } : null;
}

const isTrade = (a: ActivityView) =>
  (a.type === "BUY" || a.type === "SELL") && a.ticker !== null && !isCashLikeTicker(a.ticker);

/**
 * `dates` and `t` (your combined return index, null before you started) come
 * from the rebuilt daily series; `bench` is SPY's total-return index on the
 * same dates.
 */
export function tradingCheck(input: {
  dates: string[];
  t: (number | null)[];
  firstIdx: number | null;
  bench: number[];
  accounts: TradingAccount[];
  histories: Map<string, PriceHistory>;
}): TradingCheck {
  const { dates, t, firstIdx, bench, accounts, histories } = input;
  const end = dates.length - 1;
  const windows: TradingWindow[] = [];
  const unpriced = new Set<string>();
  if (firstIdx === null || end < 1 || t[end] === null) return { windows, unpriced: [] };

  for (const years of TRADING_WINDOWS) {
    const target = yearsBefore(dates[end], years);
    let s = -1;
    while (s + 1 < dates.length && dates[s + 1] <= target) s++;
    if (s < firstIdx || t[s] === null || !bench[s]) continue;
    const from = dates[s];
    const to = dates[end];

    // The portfolio on the first day, summed across accounts, then left alone.
    let startValue = 0;
    let endValue = 0;
    for (const account of accounts) {
      const { units, cash } = holdingsOn(account.activities, from, histories);
      startValue += cash;
      endValue += cash;
      for (const [ticker, u] of units) {
        if (Math.abs(u) < 1e-9) continue;
        const h = histories.get(ticker);
        const p0 = priceOn(h, from);
        const p1 = priceOn(h, to);
        if (!p0 || !p1 || !p0.adj) {
          unpriced.add(ticker);
          continue;
        }
        startValue += u * p0.close;
        endValue += u * p0.close * (p1.adj / p0.adj);
      }
    }
    if (startValue < MIN_START_VALUE) continue;

    const actual = (t[end] as number) / (t[s] as number) - 1;
    const untouched = endValue / startValue - 1;
    const benchReturn = bench[end] / bench[s] - 1;

    let trades = 0;
    let traded = 0;
    for (const account of accounts) {
      for (const a of account.activities) {
        const d = a.date.slice(0, 10);
        if (d <= from || d > to || !isTrade(a)) continue;
        trades++;
        traded += Math.abs(a.amount ?? 0);
      }
    }

    windows.push({
      years,
      from,
      to,
      actual,
      untouched,
      bench: benchReturn,
      edgePerYear: annualise(actual, years) - annualise(untouched, years),
      dollars: startValue * (actual - untouched),
      startValue,
      trades,
      traded,
    });
  }
  return { windows, unpriced: [...unpriced].sort() };
}
