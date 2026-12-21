import { describe, expect, it } from "vitest";
import type { Breakdowns } from "@/lib/exposure/classify";
import type { Exposure, ExposureRow } from "@/lib/exposure/lookthrough";
import { concentrationCheck, fundOverlaps } from "../concentration";

const row = (ticker: string, sources: { fund: string | null; value: number }[], total: number): ExposureRow => {
  const value = sources.reduce((s, x) => s + x.value, 0);
  return { key: ticker, kind: "company", ticker, cik: null, country: "US", name: ticker, value, pct: (value / total) * 100, sources };
};

// $100k: VOO $50k and QQQ $30k (both heavy in NVDA/AAPL/MSFT), NVDA $20k bought directly.
const TOTAL = 100_000;
const exposure: Exposure = {
  total: TOTAL,
  funds: [
    { ticker: "VOO", value: 50_000, status: "ok", asOf: null, holdingsCount: 500, matchedPct: 100 },
    { ticker: "QQQ", value: 30_000, status: "ok", asOf: null, holdingsCount: 100, matchedPct: 100 },
  ],
  rows: [
    row("NVDA", [{ fund: null, value: 20_000 }, { fund: "VOO", value: 4_000 }, { fund: "QQQ", value: 3_000 }], TOTAL),
    row("AAPL", [{ fund: "VOO", value: 3_500 }, { fund: "QQQ", value: 2_700 }], TOTAL),
    row("MSFT", [{ fund: "VOO", value: 3_000 }, { fund: "QQQ", value: 2_400 }], TOTAL),
    row("AMZN", [{ fund: "VOO", value: 2_000 }, { fund: "QQQ", value: 1_800 }], TOTAL),
    // The rest of each fund: many small holdings the other doesn't have.
    ...Array.from({ length: 15 }, (_, i) => row(`V${i}`, [{ fund: "VOO", value: 2_500 }], TOTAL)),
    ...Array.from({ length: 10 }, (_, i) => row(`Q${i}`, [{ fund: "QQQ", value: 2_010 }], TOTAL)),
  ],
};

const sectors = (pairs: [string, number][]): Breakdowns =>
  ({ sectors: pairs.map(([key, pct]) => ({ key, label: key, value: 0, pct, top: [] })), countries: [], stockValue: 0, sectorCoverage: { sp: 0, sec: 0, none: 0 } }) as Breakdowns;

describe("concentrationCheck", () => {
  it("counts a company inside funds together with shares held directly", () => {
    const w = concentrationCheck(exposure, null).warnings.find((x) => x.kind === "company");
    expect(w).toMatchObject({ kind: "company", ticker: "NVDA", severity: "high", directPct: 20 });
    if (w?.kind === "company") {
      expect(w.pct).toBeCloseTo(27, 6);
      expect(w.viaFunds.map((f) => f.fund)).toEqual(["VOO", "QQQ"]);
    }
  });

  it("warns about a dominant sector but not about bonds or unclassified", () => {
    const w = concentrationCheck(exposure, sectors([["Information Technology", 52], ["Bonds & debt", 45], ["Unclassified", 41]])).warnings;
    expect(w.filter((x) => x.kind === "sector").map((x) => x.kind === "sector" && x.sector)).toEqual(["Information Technology"]);
  });

  it("orders warnings by severity", () => {
    const sev = concentrationCheck(exposure, sectors([["Information Technology", 52]])).warnings.map((w) => w.severity);
    expect(sev).toEqual([...sev].sort((a, b) => ["high", "medium", "info"].indexOf(a) - ["high", "medium", "info"].indexOf(b)));
  });

  it("is quiet for a spread-out portfolio", () => {
    const spread: Exposure = {
      total: TOTAL,
      funds: [],
      rows: Array.from({ length: 30 }, (_, i) => row(`S${i}`, [{ fund: null, value: TOTAL / 30 }], TOTAL)),
    };
    const check = concentrationCheck(spread, sectors([["Financials", 20]]));
    expect(check.warnings).toEqual([]);
    expect(check.largest?.pct).toBeCloseTo(100 / 30, 6);
  });
});

describe("fundOverlaps", () => {
  it("measures shared holdings between two funds", () => {
    const [o] = fundOverlaps(exposure);
    expect(o.a).toBe("QQQ");
    expect(o.b).toBe("VOO");
    // min weights: NVDA 8%, AAPL 7%, MSFT 6%, AMZN 4% (VOO side) -> 25%
    expect(o.pct).toBeCloseTo(25, 6);
  });
});
