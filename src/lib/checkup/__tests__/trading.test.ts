import { describe, expect, it } from "vitest";
import type { PriceHistory } from "@/lib/market/parse";
import { buildAccountSeries } from "@/lib/returns/series";
import type { ActivityView } from "@/lib/snaptrade/types";
import { sameMoneyInIndex, tradingCheck } from "../trading";

// Weekly calendar over ~2.2 years.
const START = Date.parse("2024-10-01T00:00:00Z");
const dates = Array.from({ length: 115 }, (_, i) => new Date(START + i * 7 * 86_400_000).toISOString().slice(0, 10));
const end = dates.length - 1;

/** Linear price path; adjclose = close (no dividends). */
function history(ticker: string, price: (i: number) => number): PriceHistory {
  return { ticker, splits: [], points: dates.map((date, i) => ({ date, close: price(i), adjclose: price(i) })) };
}

const act = (date: string, type: string, ticker: string | null, units: number | null, amount: number): ActivityView => ({
  id: null,
  date: `${date}T12:00:00Z`,
  type,
  ticker,
  units,
  price: null,
  amount,
  isOption: false,
});

function check(activities: ActivityView[], histories: Map<string, PriceHistory>) {
  const series = buildAccountSeries({ id: "a", name: "A", activities, actualValue: null }, dates, histories);
  const bench = dates.map((_, i) => 100 + i);
  return tradingCheck({ dates, t: series.t, v: series.v, cf: series.cf, firstIdx: series.firstIdx, bench, accounts: [{ activities }], histories });
}

describe("tradingCheck", () => {
  // AAA climbs steadily from 100 to ~214; BBB stays at 50.
  const aaa = history("AAA", (i) => 100 + i);
  const bbb = history("BBB", () => 50);
  const histories = new Map([
    ["AAA", aaa],
    ["BBB", bbb],
  ]);

  it("shows a trade out of a winner as a cost", () => {
    // A year ago: sell all AAA, put the money into BBB, which went nowhere.
    const yearAgoIdx = dates.findIndex((d) => d >= dates[end - 52]);
    const sellDay = dates[yearAgoIdx + 1];
    const aaaPrice = 100 + yearAgoIdx + 1;
    const activities = [
      act(dates[0], "CONTRIBUTION", null, null, 1000),
      act(dates[0], "BUY", "AAA", 10, -1000),
      act(sellDay, "SELL", "AAA", 10, 10 * aaaPrice),
      act(sellDay, "BUY", "BBB", (10 * aaaPrice) / 50, -10 * aaaPrice),
    ];
    const { windows } = check(activities, histories);
    const oneYear = windows.find((w) => w.years === 1)!;

    expect(oneYear.untouched).toBeGreaterThan(0.25); // AAA kept climbing
    expect(oneYear.actual).toBeLessThan(0.02); // BBB was flat
    expect(oneYear.edgePerYear).toBeLessThan(-0.2);
    expect(oneYear.dollars).toBeLessThan(0);
    expect(oneYear.trades).toBe(2);
  });

  it("shows zero cost when you didn't trade", () => {
    const activities = [act(dates[0], "CONTRIBUTION", null, null, 1000), act(dates[0], "BUY", "AAA", 10, -1000)];
    const { windows } = check(activities, histories);
    const oneYear = windows.find((w) => w.years === 1)!;
    expect(oneYear.edgePerYear).toBeCloseTo(0, 6);
    expect(oneYear.trades).toBe(0);
  });

  it("ignores deposits: adding money isn't trading skill", () => {
    const activities = [
      act(dates[0], "CONTRIBUTION", null, null, 1000),
      act(dates[0], "BUY", "AAA", 10, -1000),
      act(dates[end - 10], "CONTRIBUTION", null, null, 5000),
    ];
    const oneYear = check(activities, histories).windows.find((w) => w.years === 1)!;
    // Untouched keeps the start cash (0) and AAA; actual has new cash sitting idle near the end.
    expect(Math.abs(oneYear.actual - oneYear.untouched)).toBeLessThan(0.05);
  });

  it("only reports windows your history covers", () => {
    const activities = [act(dates[0], "CONTRIBUTION", null, null, 1000), act(dates[0], "BUY", "AAA", 10, -1000)];
    expect(check(activities, histories).windows.map((w) => w.years)).toEqual([1]);
  });

  it("judges trading only when you sold from a mostly invested start", () => {
    // Buy-only, every two weeks: nothing sold, so no "did trading help" verdict.
    const activities: ActivityView[] = [act(dates[0], "CONTRIBUTION", null, null, 1000), act(dates[0], "BUY", "AAA", 10, -1000)];
    for (let i = 2; i < end; i += 2) {
      activities.push(act(dates[i], "CONTRIBUTION", null, null, 200));
      activities.push(act(dates[i], "BUY", "AAA", 200 / (100 + i), -200));
    }
    const oneYear = check(activities, histories).windows.find((w) => w.years === 1)!;
    expect(oneYear.sells).toBe(0);
    expect(oneYear.judgesTrading).toBe(false);
    expect(oneYear.index.netDeposits).toBeGreaterThan(4000);
    expect(oneYear.index.actualValue).toBeGreaterThan(0);
  });
});

describe("sameMoneyInIndex", () => {
  it("replays deposits through the index on the same days", () => {
    // Index doubles on day 2. Start with 100, deposit 50 on day 1 (before the jump).
    const v = [100, 150, 150];
    const cf = [100, 150, 150];
    const bench = [1, 1, 2];
    const r = sameMoneyInIndex(v, cf, bench, 0, 2);
    expect(r.indexValue).toBeCloseTo(300);
    expect(r.actualValue).toBe(150);
    expect(r.netDeposits).toBe(50);
    expect(r.startValue).toBe(100);
  });

  it("takes withdrawals out on the day they happen", () => {
    const r = sameMoneyInIndex([100, 50, 50], [100, 50, 50], [1, 1, 1.1], 0, 2);
    expect(r.indexValue).toBeCloseTo(55);
  });
});
