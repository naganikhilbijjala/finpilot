import { describe, expect, it } from "vitest";
import { categoryOf, isLeveraged, isSp500Label, RiskReturnBuilder, type NumRow } from "../riskReturn";

const row = (over: Partial<NumRow>): NumRow => ({
  adsh: "a",
  tag: "AvgAnnlRtrPct",
  ddate: "20251231",
  qtrs: "4",
  cls: "",
  otherdims: "",
  value: "0",
  ...over,
});
const cls = (id: string, extra = "") => `Class=${id};LegalEntity=S1;${extra}`;

describe("RiskReturnBuilder", () => {
  it("keeps before-tax class returns and the S&P 500 index, not after-tax figures", () => {
    const b = new RiskReturnBuilder("20251231");
    b.add(row({ otherdims: cls("C1"), value: "0.20" }), "2026-03-01");
    b.add(row({ otherdims: cls("C1"), qtrs: "20", value: "0.15" }), "2026-03-01");
    b.add(row({ otherdims: cls("C1", "PerformanceMeasure=AfterTaxesOnDistributions;"), value: "0.18" }), "2026-03-01");
    b.add(
      row({ cls: "C1", otherdims: "LegalEntity=S1;PerformanceMeasure=SP500Index;", value: "0.1788" }),
      "2026-03-01",
    );
    b.add(
      row({ cls: "C1", otherdims: "LegalEntity=S1;PerformanceMeasure=IndexSP001;", value: "0.1788" }),
      "2026-03-01",
    );
    const funds = b.build([{ seriesId: "S1", seriesName: "Acme Growth Fund", classId: "C1", ticker: "ACME" }]);
    expect(funds).toHaveLength(1);
    expect(funds[0]).toMatchObject({ ticker: "ACME", r1: 0.2, r5: 0.15, r10: null, category: "us", leveraged: false });
    expect(b.sp500().r1).toBe(0.1788);
  });

  it("takes figures dated with the prospectus date, but not ones from before the year end", () => {
    const b = new RiskReturnBuilder("20251231");
    b.add(row({ ddate: "20260430", otherdims: cls("C1"), value: "0.1786" }), "2026-04-28");
    b.add(row({ ddate: "20241231", otherdims: cls("C2"), value: "0.29" }), "2026-04-28");
    const funds = b.build([
      { seriesId: "S1", seriesName: "One", classId: "C1", ticker: "ONE" },
      { seriesId: "S2", seriesName: "Two", classId: "C2", ticker: "TWO" },
    ]);
    expect(funds.map((f) => f.ticker)).toEqual(["ONE"]);
  });

  it("uses the latest filing, counts calendar years beating the S&P 500, and flags sales-load figures", () => {
    const b = new RiskReturnBuilder("20251231");
    b.add(row({ otherdims: cls("C1"), value: "0.10" }), "2026-01-01");
    b.add(row({ otherdims: cls("C1"), value: "0.25" }), "2026-05-01");
    for (const [year, v] of [
      [2023, 0.3],
      [2024, 0.2],
      [2025, 0.25],
    ] as const) {
      b.add(row({ tag: "AnnlRtrPct", ddate: `${year}1231`, otherdims: cls("C1"), value: String(v) }), "2026-05-01");
    }
    // A load class: its 1-year figure deducts the sales charge, its bar doesn't.
    b.add(row({ otherdims: cls("C2"), value: "0.20" }), "2026-05-01");
    b.add(row({ tag: "AnnlRtrPct", ddate: "20251231", otherdims: cls("C2"), value: "0.25" }), "2026-05-01");
    expect(b.mismatches()).toEqual(["C2"]);

    const [fund] = b.build([{ seriesId: "S1", seriesName: "One", classId: "C1", ticker: "ONE" }]);
    expect(fund.r1).toBe(0.25);
    // 2023: 30% vs 26.29% (beat); 2024: 20% vs 25.02%; 2025: 25% vs 17.88% (beat).
    expect(fund).toMatchObject({ years: 3, beat: 2 });
    // Each calendar year, newest first, ten slots; years before the record are null.
    expect(fund.annual).toEqual([0.25, 0.2, 0.3, null, null, null, null, null, null, null]);
  });

  it("shows the share class with the longest record, then the cheapest", () => {
    const b = new RiskReturnBuilder("20251231");
    for (const [id, fee, ten] of [
      ["CI", "0.0001", false],
      ["CA", "0.0004", true],
      ["CE", "0.0003", true],
    ] as const) {
      b.add(row({ otherdims: cls(id), value: "0.17" }), "2026-03-01");
      if (ten) b.add(row({ otherdims: cls(id), qtrs: "40", value: "0.14" }), "2026-03-01");
      b.add(row({ tag: "NetExpensesOverAssets", otherdims: cls(id), value: fee }), "2026-03-01");
    }
    const [fund] = b.build([
      { seriesId: "S1", seriesName: "Index", classId: "CI", ticker: "INST" },
      { seriesId: "S1", seriesName: "Index", classId: "CA", ticker: "ADM" },
      { seriesId: "S1", seriesName: "Index", classId: "CE", ticker: "ETF" },
    ]);
    expect(fund).toMatchObject({ ticker: "ETF", fee: 0.0003, tickers: ["ADM", "ETF", "INST"] });
  });
});

describe("labels", () => {
  it("recognises S&P 500 index labels", () => {
    expect(isSp500Label("SP500Index")).toBe(true);
    expect(isSp500Label("SAndP500Index")).toBe(true);
    expect(isSp500Label("index_SP_500_Index_reflects_no_deduction_for_fees_expenses_or_taxes")).toBe(true);
    expect(isSp500Label("index_SP_500_Price_Return_Index_reflects_no_deduction")).toBe(false);
    expect(isSp500Label("SP500GrowthIndex")).toBe(false);
  });
  it("categorises and flags funds by name", () => {
    expect(categoryOf("Vanguard Total Bond Market Index Fund")).toBe("bond");
    expect(categoryOf("Vanguard Equity Income Fund")).toBe("us");
    expect(categoryOf("Fidelity International Index Fund")).toBe("intl");
    expect(categoryOf("Vanguard Target Retirement 2050 Fund")).toBe("allocation");
    expect(isLeveraged("Direxion Daily Semiconductor Bull 3X ETF")).toBe(true);
    expect(isLeveraged("ProShares UltraPro QQQ")).toBe(true);
    expect(isLeveraged("Rydex NASDAQ-100(R) 2x Strategy Fund")).toBe(true);
    expect(isLeveraged("ULTRANASDAQ-100 PROFUND")).toBe(true);
    expect(isLeveraged("Vanguard 500 Index Fund")).toBe(false);
    expect(isLeveraged("Fidelity Ultra-Short Bond Fund")).toBe(false);
  });
});
