import { describe, expect, it } from "vitest";
import type { AccountView, ActivityView, PositionView } from "@/lib/snaptrade/types";
import { estimateHarvest, isTaxSheltered, netCapitalGains, scanForLosses } from "../harvest";
import { fifoLots, isLongTerm, reconcileLots } from "../lots";

const act = (date: string, type: string, ticker: string, units: number, amount: number): ActivityView => ({
  id: null,
  date: `${date}T15:00:00Z`,
  type,
  ticker,
  units,
  price: null,
  amount,
  isOption: false,
});
const account = (id: string, name: string, rawType: string | null = "Individual"): AccountView => ({
  id,
  name,
  institution: "Robinhood",
  maskedNumber: "1234",
  rawType,
  totalValue: null,
  cash: null,
  currency: "USD",
  holdingsSyncedAt: null,
  initialSyncCompleted: true,
});
const position = (ticker: string, units: number, price: number, averageCost: number): PositionView => ({
  ticker,
  description: null,
  kind: "stock",
  units,
  price,
  averageCost,
  marketValue: units * price,
  unrealizedPnl: units * (price - averageCost),
  unrealizedPct: null,
  currency: "USD",
  cashEquivalent: false,
});

describe("lots", () => {
  it("counts long term only after the first anniversary", () => {
    expect(isLongTerm("2025-03-10", "2026-03-10")).toBe(false);
    expect(isLongTerm("2025-03-10", "2026-03-11")).toBe(true);
  });

  it("sells the oldest shares first and records the gain's term", () => {
    const h = fifoLots(
      [
        act("2024-01-02", "BUY", "AAA", 10, -1000),
        act("2026-02-01", "BUY", "AAA", 10, -2000),
        act("2026-06-01", "SELL", "AAA", 15, 2250),
      ],
      "AAA",
    );
    // 10 from 2024 (long, cost 1000, proceeds 1500), 5 from 2026 (short, cost 1000, proceeds 750).
    expect(h.realized.map((r) => [r.term, Math.round(r.proceeds - r.cost)])).toEqual([
      ["long", 500],
      ["short", -250],
    ]);
    expect(h.lots).toEqual([{ date: "2026-02-01", units: 5, cost: 1000 }]);
    expect(h.complete).toBe(true);
  });

  it("notices a sale with no matching purchases", () => {
    expect(fifoLots([act("2026-06-01", "SELL", "AAA", 5, 500)], "AAA").complete).toBe(false);
  });

  it("reconciles with the broker across a split, and refuses when the history is incomplete", () => {
    const lots = [{ date: "2024-01-02", units: 10, cost: 1000 }];
    expect(reconcileLots(lots, 40, 1000)?.[0].units).toBe(40); // 4-for-1 split
    expect(reconcileLots(lots, 13, 1300)).toBeNull(); // shares transferred in
    expect(reconcileLots(lots, 10, 1500)).toBeNull(); // cost doesn't match
  });
});

describe("scanForLosses", () => {
  const today = "2026-12-21";

  it("finds losses in taxable accounts, splits them by term and flags recent buys anywhere", () => {
    const taxable = account("t", "Robinhood Individual");
    const ira = account("r", "Roth", "Roth IRA");
    const scan = scanForLosses(
      [
        {
          account: taxable,
          positions: [position("AAA", 20, 50, 100), position("BBB", 5, 120, 100)],
          activities: [
            act("2024-06-03", "BUY", "AAA", 10, -1000),
            act("2026-05-01", "BUY", "AAA", 10, -1000),
            act("2025-01-02", "BUY", "BBB", 5, -500),
            act("2026-03-02", "BUY", "CCC", 10, -1000),
            act("2026-09-01", "SELL", "CCC", 10, 700),
          ],
        },
        {
          account: ira,
          positions: [position("DDD", 10, 5, 10)],
          activities: [act("2026-12-10", "BUY", "AAA", 1, -50)],
        },
      ],
      today,
    );
    expect(scan.candidates.map((c) => c.ticker)).toEqual(["AAA"]); // BBB is up; DDD is in the IRA
    const aaa = scan.candidates[0];
    expect(aaa.loss).toBe(-1000);
    expect(aaa.longTerm).toBe(-500);
    expect(aaa.shortTerm).toBe(-500);
    expect(aaa.recentBuys).toEqual([{ date: "2026-12-10", accountName: "Roth", units: 1, sheltered: true }]);
    expect(scan.realized).toEqual({ short: -300, long: 0, complete: true });
    expect(scan.shelteredAccounts).toEqual(["Roth"]);
  });

  it("recognises retirement accounts by type or name", () => {
    expect(isTaxSheltered(account("a", "Brokerage", "Traditional IRA"))).toBe(true);
    expect(isTaxSheltered(account("a", "My 401(k)", null))).toBe(true);
    expect(isTaxSheltered(account("a", "Robinhood Individual", "Individual"))).toBe(false);
  });
});

describe("tax estimate", () => {
  it("offsets gains first, then $3,000 of income, then carries the rest forward", () => {
    // $2,000 of short-term gains this year, harvest a $7,000 loss at 22%.
    const e = estimateHarvest({ short: 2000, long: 0 }, { short: -7000, long: 0 }, 0.22);
    expect(e.offsetsGains).toBe(2000);
    expect(e.againstIncome).toBe(3000);
    expect(e.carriedForward).toBe(2000);
    expect(e.saved).toBeCloseTo((2000 + 3000) * 0.22);
  });

  it("taxes long-term gains at the lower rate", () => {
    const n = netCapitalGains(-1000, 5000, 0.24);
    expect(n.longGain).toBe(4000);
    expect(n.tax).toBeCloseTo(4000 * 0.15);
    expect(estimateHarvest({ short: 0, long: 4000 }, { short: 0, long: -4000 }, 0.24).saved).toBeCloseTo(600);
  });
});

describe("scanForLosses with options", () => {
  const info = {
    symbol: "NVDA  260116C00150000",
    underlying: "NVDA",
    optionType: "CALL" as const,
    strike: 150,
    expiration: "2026-01-16",
    multiplier: 100,
  };
  const opt = (date: string, type: string, action: string | null, units: number, amount: number): ActivityView => ({
    ...act(date, type, "X", units, amount),
    ticker: null,
    isOption: true,
    option: { ...info, action },
  });

  it("counts closed option trades this year and lists open options at a loss", () => {
    const scan = scanForLosses(
      [
        {
          account: account("t", "Robinhood Individual"),
          positions: [],
          options: [
            {
              ...info,
              contracts: 2,
              price: 1.5,
              averageCost: 4,
              marketValue: 300,
              costBasis: 800,
              unrealizedPnl: -500,
              currency: "USD",
            },
          ],
          activities: [
            // Closed for a $200 gain this year.
            {
              ...opt("2026-03-01", "BUY", "BUY_TO_OPEN", 1, -100),
              option: { ...info, symbol: "AAPL C", action: "BUY_TO_OPEN" },
            },
            {
              ...opt("2026-04-01", "SELL", "SELL_TO_CLOSE", 1, 300),
              option: { ...info, symbol: "AAPL C", action: "SELL_TO_CLOSE" },
            },
            // The open NVDA calls, bought this month.
            opt("2026-12-01", "BUY", "BUY_TO_OPEN", 2, -800),
          ],
        },
      ],
      "2026-12-21",
    );
    expect(scan.realized.short).toBe(200);
    expect(scan.candidates).toHaveLength(1);
    const c = scan.candidates[0];
    expect(c.kind).toBe("option");
    expect(c.loss).toBe(-500);
    expect(c.shortTerm).toBe(-500);
    expect(c.recentBuys.map((b) => b.what)).toEqual(["NVDA $150 Call"]);
  });
});
