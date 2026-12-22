import { describe, expect, it } from "vitest";
import { yearToDate } from "../ytd";

const p = (date: string, adjclose: number, close = adjclose) => ({ date, close, adjclose });

describe("yearToDate", () => {
  it("measures from the last close of the previous year, on adjusted closes", () => {
    // A December payout drops the price; the adjusted close keeps the investor whole.
    const r = yearToDate(
      [p("2025-12-30", 99), p("2025-12-31", 100), p("2026-06-30", 110), p("2026-12-21", 125, 90)],
      2026,
    );
    expect(r?.value).toBeCloseTo(0.25);
    expect(r?.through).toBe("2026-12-21");
  });

  it("is null without a close on both sides of the year start", () => {
    expect(yearToDate([p("2026-03-01", 10), p("2026-12-01", 12)], 2026)).toBeNull();
    expect(yearToDate([p("2025-12-31", 10)], 2026)).toBeNull();
  });
});
