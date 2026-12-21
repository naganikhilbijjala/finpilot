// "How did my picks do?" For the last 1 and 3 years, two comparisons:
//
// 1. Same money in the S&P 500: what you have now, against what you'd have if
//    your starting balance and every deposit and withdrawal, on the same days,
//    had gone into an S&P 500 fund. Fits anyone, including people who only buy.
// 2. Did selling help? Your actual time-weighted return against the portfolio
//    you held at the start, left alone. Only meaningful when you sold
//    something and the starting portfolio was mostly invested, so the card
//    shows it only then (see `judgesTrading`).

import type { PriceHistory } from "@/lib/market/parse";
import { isCashLikeTicker } from "@/lib/snaptrade/aggregate";
import type { ActivityView } from "@/lib/snaptrade/types";
import { yearsBefore } from "@/lib/investors/clone";
import { holdingsOn } from "@/lib/returns/series";

export const TRADING_WINDOWS = [1, 3] as const;
/** Below this, a percentage comparison means little. */
const MIN_START_VALUE = 100;
/** Above this share of cash at the start, "left alone" is mostly cash and says little. */
const MAX_START_CASH_SHARE = 0.25;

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
  sells: number;
  /** Cash as a share of the start-of-window portfolio. */
  startCashShare: number;
  /** Whether the "left alone" comparison is meaningful: you sold, and you started mostly invested. */
  judgesTrading: boolean;
  /** Same money in the S&P 500. */
  index: SameMoneyInIndex;
}

export interface SameMoneyInIndex {
  /** Your value at the end of the window. */
  actualValue: number;
  /** Your starting balance and every deposit/withdrawal, on the same days, in SPY. */
  indexValue: number;
  /** Your balance at the start of the window. */
  startValue: number;
  /** Deposits minus withdrawals during the window. */
  netDeposits: number;
}

export interface TradingCheck {
  windows: TradingWindow[];
  /** Holdings at a window start that had no price history, so were left out. */
  unpriced: string[];
}

/**
 * Replays your money through the benchmark: start with your balance on day
 * `s`, grow it with the index, and add or take out each day's net deposits.
 */
export function sameMoneyInIndex(v: number[], cf: number[], bench: number[], s: number, end: number): SameMoneyInIndex {
  let value = v[s];
  for (let i = s + 1; i <= end; i++) {
    if (bench[i - 1]) value *= bench[i] / bench[i - 1];
    value += cf[i] - cf[i - 1];
  }
  return { actualValue: v[end], indexValue: value, startValue: v[s], netDeposits: cf[end] - cf[s] };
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
  /** Combined daily value and cumulative net deposits, from the same series. */
  v: number[];
  cf: number[];
  firstIdx: number | null;
  bench: number[];
  accounts: TradingAccount[];
  histories: Map<string, PriceHistory>;
}): TradingCheck {
  const { dates, t, v, cf, firstIdx, bench, accounts, histories } = input;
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
    let startCash = 0;
    for (const account of accounts) {
      const { units, cash } = holdingsOn(account.activities, from, histories);
      startValue += cash;
      startCash += cash;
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
    let sells = 0;
    for (const account of accounts) {
      for (const a of account.activities) {
        const d = a.date.slice(0, 10);
        if (d <= from || d > to || !isTrade(a)) continue;
        trades++;
        if (a.type === "SELL") sells++;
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
      sells,
      startCashShare: Math.max(0, startCash) / startValue,
      judgesTrading: sells > 0 && Math.max(0, startCash) / startValue <= MAX_START_CASH_SHARE,
      index: sameMoneyInIndex(v, cf, bench, s, end),
    });
  }
  return { windows, unpriced: [...unpriced].sort() };
}
