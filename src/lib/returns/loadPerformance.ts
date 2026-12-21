import "server-only";
import { fetchPriceHistories } from "@/lib/market/history";
import { isCashLikeTicker } from "@/lib/snaptrade/aggregate";
import type { SnapshotFailure } from "@/lib/snaptrade/types";
import type { PriceHistory } from "@/lib/market/parse";
import type { AccountInput } from "./compute";
import { loadInputs } from "./load";
import { buildAccountSeries, combineSeries, forwardFill, type AccountSeries } from "./series";

const BENCHMARKS = [
  { key: "SPY", label: "S&P 500" },
  { key: "QQQ", label: "Nasdaq-100" },
  { key: "VTI", label: "US total market" },
] as const;

export interface PerfAccount {
  id: string;
  name: string;
  v: number[];
  cf: number[];
  t: (number | null)[];
  firstIdx: number | null;
  /** Reconstructed vs real balance today, in percent. */
  diffPct: number | null;
  missingPrices: string[];
}

export interface PerformanceData {
  dates: string[];
  /** First entry is the all-accounts total. */
  accounts: PerfAccount[];
  /** Total-return price index (dividends reinvested), aligned to dates. */
  benchmarks: { key: string; label: string; b: number[] }[];
  failures: SnapshotFailure[];
  asOf: string;
}

const round = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;

const toPerf = (s: AccountSeries): PerfAccount => ({
  id: s.id,
  name: s.name,
  v: s.v.map((x) => round(x, 2)),
  cf: s.cf.map((x) => round(x, 2)),
  t: s.t.map((x) => (x === null ? null : round(x, 4))),
  firstIdx: s.firstIdx,
  diffPct: s.checks.diffPct === null ? null : round(s.checks.diffPct, 2),
  missingPrices: s.checks.missingPrices,
});

export interface LoadedHistory {
  dates: string[];
  inputs: AccountInput[];
  /** Prices for every ticker traded, plus the benchmarks. */
  histories: Map<string, PriceHistory>;
  series: AccountSeries[];
  failures: SnapshotFailure[];
}

/** Transactions, prices and rebuilt daily values for the chosen accounts. */
export async function loadHistory(include?: (accountId: string) => boolean): Promise<LoadedHistory> {
  const { inputs, failures } = await loadInputs(include);

  const from = inputs
    .flatMap((i) => i.activities.map((a) => a.date.slice(0, 10)))
    .sort()[0];
  if (!from) return { dates: [], inputs, histories: new Map(), series: [], failures };

  const tickers = inputs.flatMap((i) =>
    i.activities.flatMap((a) =>
      a.ticker && !a.isOption && !isCashLikeTicker(a.ticker) ? [a.ticker] : []
    )
  );
  const { histories } = await fetchPriceHistories(
    [...tickers, ...BENCHMARKS.map((b) => b.key)],
    from
  );

  const spy = histories.get("SPY");
  if (!spy) throw new Error("Benchmark price history is unavailable right now");
  const dates = spy.points.map((p) => p.date).filter((d) => d >= from);

  const series = inputs.map((i) =>
    buildAccountSeries({ id: i.id, name: i.name, activities: i.activities, actualValue: i.totalValue }, dates, histories)
  );
  return { dates, inputs, histories, series, failures };
}

/** A benchmark's total-return index (dividends reinvested), aligned to `dates`. */
export function benchmarkIndex(dates: string[], history: PriceHistory): number[] {
  return forwardFill(dates, history.points.map((p) => ({ date: p.date, value: p.adjclose }))).map((x) => round(x, 4));
}

/**
 * Rebuilds each account's daily value from its transactions and market prices,
 * and aligns benchmark total-return indexes to the same calendar.
 */
export async function loadPerformance(
  include?: (accountId: string) => boolean,
  totalName = "All accounts"
): Promise<PerformanceData> {
  const { dates, histories, series, failures } = await loadHistory(include);
  if (dates.length === 0) {
    return { dates: [], accounts: [], benchmarks: [], failures, asOf: new Date().toISOString() };
  }

  const benchmarks = BENCHMARKS.flatMap((b) => {
    const h = histories.get(b.key);
    return h ? [{ key: b.key, label: b.label, b: benchmarkIndex(dates, h) }] : [];
  });

  const all = combineSeries("all", totalName, series);
  return {
    dates,
    accounts: [all, ...series].map(toPerf),
    benchmarks,
    failures,
    asOf: new Date().toISOString(),
  };
}
