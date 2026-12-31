import { describe, expect, it } from "vitest";
import type { ActivityView } from "@/lib/snaptrade/types";
import { summarizeRealized } from "../realized";

const act = (date: string, type: string, ticker: string, units: number | null, amount: number): ActivityView => ({
  id: null,
  date: `${date}T15:00:00Z`,
  type,
  ticker,
  units,
  price: null,
  amount,
  isOption: false,
});

describe("summarizeRealized", () => {
  it("adds up sale gains and dividends, all time and this year", () => {
    const s = summarizeRealized(
      [
        {
          activities: [
            act("2024-01-02", "BUY", "AAA", 10, -1000),
            act("2025-05-01", "SELL", "AAA", 5, 800), // +300
            act("2026-03-01", "SELL", "AAA", 5, 400), // -100
            act("2025-06-01", "DIVIDEND", "BBB", null, 20),
            act("2026-06-01", "DIVIDEND", "BBB", null, 30),
            act("2026-02-01", "BUY", "SWVXX", 100, -100),
            act("2026-02-02", "SELL", "SWVXX", 100, 100),
          ],
        },
      ],
      new Map(),
      "2026",
      (t) => t === "SWVXX",
    );
    expect(s.realized).toBe(200);
    expect(s.realizedThisYear).toBe(-100);
    expect(s.dividends).toBe(50);
    expect(s.dividendsThisYear).toBe(30);
    expect(s.rows.map((r) => r.ticker)).toEqual(["AAA", "BBB"]);
    expect(s.unmatched).toEqual([]);
  });

  it("puts trades either side of a stock split on the same share basis", () => {
    // Bought 10 before a 4-for-1 split, sold 40 (post-split shares) after it.
    const s = summarizeRealized(
      [{ activities: [act("2024-01-02", "BUY", "NVDA", 10, -4000), act("2025-01-02", "SELL", "NVDA", 40, 6000)] }],
      new Map([["NVDA", [{ date: "2024-06-10", factor: 4 }]]]),
      "2026",
    );
    expect(s.realized).toBe(2000);
    expect(s.unmatched).toEqual([]);
  });

  it("flags sales of shares that were never bought in the history", () => {
    const s = summarizeRealized([{ activities: [act("2026-01-02", "SELL", "XYZ", 5, 500)] }], new Map(), "2026");
    expect(s.unmatched).toEqual(["XYZ"]);
    expect(s.realized).toBe(0);
  });

  it("adds closed option trades, grouped by underlying stock", () => {
    const option = (
      date: string,
      type: string,
      action: string | null,
      units: number,
      amount: number,
    ): ActivityView => ({
      ...act(date, type, "IGNORED", units, amount),
      ticker: null,
      isOption: true,
      option: {
        symbol: "NVDA  260116C00150000",
        underlying: "NVDA",
        optionType: "CALL",
        strike: 150,
        expiration: "2026-01-16",
        multiplier: 100,
        action,
      },
    });
    const s = summarizeRealized(
      [
        {
          activities: [
            act("2025-01-02", "BUY", "NVDA", 10, -1000),
            act("2026-02-02", "SELL", "NVDA", 10, 1500), // stock +500
            option("2025-12-01", "BUY", "BUY_TO_OPEN", 1, -300),
            option("2026-01-16", "OPTIONEXPIRATION", null, 1, 0), // option -300
          ],
        },
      ],
      new Map(),
      "2026",
    );
    expect(s.realized).toBe(200);
    expect(s.optionsRealized).toBe(-300);
    expect(s.optionsRealizedThisYear).toBe(-300);
    expect(s.rows.map((r) => [r.ticker, r.kind, r.realized])).toEqual([
      ["NVDA", "stock", 500],
      ["NVDA", "option", -300],
    ]);
  });

  it("spots holdings sold but not reported yet, and dates the history", () => {
    const s = summarizeRealized(
      [
        {
          name: "Robinhood",
          activities: [
            act("2025-01-02", "BUY", "GONE", 10, -1000), // no longer held, no sale recorded
            act("2025-01-02", "BUY", "HELD", 5, -500),
            act("2025-02-01", "BUY", "SOLD", 2, -200),
            act("2025-12-30", "SELL", "SOLD", 2, 150), // sold and reported
            act("2025-12-30", "BUY", "SWVXX", 100, -100),
          ],
          positions: [{ ticker: "HELD", units: 5 }],
        },
      ],
      new Map(),
      "2025",
      (t) => t === "SWVXX",
    );
    expect(s.unreported).toEqual([{ ticker: "GONE", accountName: "Robinhood", cost: 1000 }]);
    expect(s.through).toBe("2025-12-30");
    expect(s.realized).toBe(-50);
  });

  it("can't spot unreported sales without today's holdings", () => {
    const s = summarizeRealized([{ activities: [act("2025-01-02", "BUY", "GONE", 10, -1000)] }], new Map(), "2025");
    expect(s.unreported).toEqual([]);
  });
});
