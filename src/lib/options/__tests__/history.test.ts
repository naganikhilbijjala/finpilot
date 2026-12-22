import { describe, expect, it } from "vitest";
import type { ActivityView } from "@/lib/snaptrade/types";
import { optionHistories, optionLabel } from "../history";

const info = (action: string | null) => ({
  symbol: "NVDA  260116C00150000",
  underlying: "NVDA",
  optionType: "CALL" as const,
  strike: 150,
  expiration: "2026-01-16",
  multiplier: 100,
  action,
});
const opt = (
  date: string,
  type: string,
  action: string | null,
  units: number,
  amount: number | null,
): ActivityView => ({
  id: null,
  date: `${date}T15:00:00Z`,
  type,
  ticker: null,
  units,
  price: null,
  amount,
  isOption: true,
  option: info(action),
});
const only = (acts: ActivityView[]) => [...optionHistories(acts).values()][0];

describe("optionHistories", () => {
  it("bought then sold for a profit", () => {
    const h = only([
      opt("2025-10-01", "BUY", "BUY_TO_OPEN", 2, -500),
      opt("2025-11-01", "SELL", "SELL_TO_CLOSE", 2, 900),
    ]);
    expect(h.closes).toEqual([{ date: "2025-11-01", gain: 400, term: "short", how: "trade" }]);
    expect(h.open).toEqual([]);
  });

  it("bought and expired worthless loses the premium", () => {
    const h = only([
      opt("2025-12-01", "BUY", "BUY_TO_OPEN", 1, -300),
      opt("2026-01-16", "OPTIONEXPIRATION", null, 1, 0),
    ]);
    expect(h.closes.map((c) => [c.gain, c.how])).toEqual([[-300, "expired"]]);
  });

  it("written (sold to open) and expired keeps the premium; bought back costs the difference", () => {
    const expired = only([
      opt("2025-12-01", "SELL", "SELL_TO_OPEN", 1, 250),
      opt("2026-01-16", "OPTIONEXPIRATION", null, 0, 0),
    ]);
    expect(expired.closes.map((c) => c.gain)).toEqual([250]);
    const bought = only([
      opt("2025-12-01", "SELL", "SELL_TO_OPEN", 2, 400),
      opt("2025-12-20", "BUY", "BUY_TO_CLOSE", 1, -300),
    ]);
    expect(bought.closes.map((c) => c.gain)).toEqual([-100]); // half the premium (200) minus 300
    expect(bought.open).toEqual([{ date: "2025-12-01", contracts: -1, cash: 200 }]);
  });

  it("partial closes match the oldest contracts first", () => {
    const h = only([
      opt("2025-01-02", "BUY", "BUY_TO_OPEN", 1, -100),
      opt("2025-02-02", "BUY", "BUY_TO_OPEN", 1, -300),
      opt("2025-03-02", "SELL", "SELL_TO_CLOSE", 1, 250),
    ]);
    expect(h.closes.map((c) => c.gain)).toEqual([150]);
    expect(h.open).toEqual([{ date: "2025-02-02", contracts: 1, cash: -300 }]);
  });

  it("opens and closes on the same day in the right order", () => {
    // Day trade listed close-first by the broker.
    const h = only([
      opt("2025-05-05", "SELL", "SELL_TO_CLOSE", 1, 260),
      opt("2025-05-05", "BUY", "BUY_TO_OPEN", 1, -200),
    ]);
    expect(h.closes.map((c) => c.gain)).toEqual([60]);
    expect(h.unmatched).toBe(false);
  });

  it("flags a close with no opening trade in the history", () => {
    const h = only([opt("2026-01-02", "SELL", "SELL_TO_CLOSE", 1, 200)]);
    expect(h.unmatched).toBe(true);
    expect(h.closes).toEqual([]);
  });

  it("labels contracts readably", () => {
    expect(optionLabel(info(null))).toBe("NVDA $150 Call · Jan 16, 2026");
  });
});
