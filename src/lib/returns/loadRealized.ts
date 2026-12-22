import "server-only";
import { cache } from "react";
import { fetchPriceHistories } from "@/lib/market/history";
import type { Split } from "@/lib/market/parse";
import { resolvePageView } from "@/lib/groups/views";
import { isCashLikeTicker } from "@/lib/snaptrade/aggregate";
import type { SnapshotFailure } from "@/lib/snaptrade/types";
import { loadInputs } from "./load";
import { summarizeRealized, type RealizedSummary } from "./realized";

export interface LoadedRealized extends RealizedSummary {
  year: string;
  failures: SnapshotFailure[];
}

/** Today's year in US Eastern time (where the tax year's trades settle). */
const easternYear = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }).slice(0, 4);

async function load(viewKey: string): Promise<LoadedRealized> {
  const { include } = await resolvePageView(viewKey, "mine");
  const { inputs, failures } = await loadInputs(include);

  // Split history only for tickers that were sold, from their first trade.
  const firstTrade = new Map<string, string>();
  const sold = new Set<string>();
  for (const i of inputs) {
    for (const a of i.activities) {
      if (!a.ticker || a.isOption || isCashLikeTicker(a.ticker)) continue;
      const d = a.date.slice(0, 10);
      if (a.type === "SELL") sold.add(a.ticker);
      if (!firstTrade.has(a.ticker) || d < firstTrade.get(a.ticker)!) firstTrade.set(a.ticker, d);
    }
  }
  const from = [...sold].map((t) => firstTrade.get(t)!).sort()[0];
  const splits = new Map<string, Split[]>();
  if (from) {
    const { histories } = await fetchPriceHistories([...sold], from);
    for (const [t, h] of histories) splits.set(t, h.splits);
  }

  const year = easternYear();
  return { ...summarizeRealized(inputs, splits, year, isCashLikeTicker), year, failures };
}

/** Realized gains and dividends for an account view (by key); shared by every component in one request. */
export const loadRealized = cache(load);
