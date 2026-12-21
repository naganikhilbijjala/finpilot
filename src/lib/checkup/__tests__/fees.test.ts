import { describe, expect, it } from "vitest";
import { compoundedCost, feeCheck, feeLevel } from "../fees";

describe("compoundedCost", () => {
  it("is zero with no fee and grows faster than the simple sum", () => {
    expect(compoundedCost(10_000, 0)).toBe(0);
    // 1% on $10k: $100 a year, but far more than 20 x $100 once compounding is lost.
    const cost = compoundedCost(10_000, 0.01);
    expect(cost).toBeGreaterThan(2_000);
    expect(cost).toBeCloseTo(10_000 * (1.07 ** 20 - 1.06 ** 20), 6);
  });
});

describe("feeCheck", () => {
  const check = feeCheck(
    [
      { ticker: "VOO", value: 50_000, ratio: 0.0003, periodEnd: "2026-06-30" },
      { ticker: "ARKK", value: 10_000, ratio: 0.0075, periodEnd: "2026-06-30" },
      { ticker: "SPY", value: 5_000, ratio: null, periodEnd: null },
    ],
    100_000
  );

  it("costs each fund in dollars, most expensive first", () => {
    expect(check.rows.map((r) => r.ticker)).toEqual(["ARKK", "VOO", "SPY"]);
    expect(check.rows[0].annualCost).toBeCloseTo(75, 6);
    expect(check.rows[1].annualCost).toBeCloseTo(15, 6);
  });

  it("weights the fee over funds, and over everything invested", () => {
    expect(check.annualCost).toBeCloseTo(90, 6);
    expect(check.fundRatio).toBeCloseTo(90 / 60_000, 9);
    expect(check.portfolioRatio).toBeCloseTo(90 / 100_000, 9); // stocks count as 0%
  });

  it("only counts savings for funds dearer than a low-cost index fund", () => {
    expect(check.rows.find((r) => r.ticker === "VOO")?.saving20).toBe(0);
    expect(check.rows.find((r) => r.ticker === "ARKK")?.saving20).toBeGreaterThan(0);
  });

  it("lists funds whose fee couldn't be found instead of guessing", () => {
    expect(check.unknown).toEqual(["SPY"]);
    expect(check.knownValue).toBe(60_000);
  });

  it("grades fees", () => {
    expect(feeLevel(0.0003)).toBe("low");
    expect(feeLevel(0.0025)).toBe("moderate");
    expect(feeLevel(0.0075)).toBe("high");
  });
});
