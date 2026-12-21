import { describe, expect, it } from "vitest";
import type { NportHolding } from "@/lib/exposure/nport";
import { chooseAlternatives, holdingWeights, overlapPct } from "../alternatives";
import { assetOf, publishedFee, sameAssetFunds } from "../publishedFees";

const h = (name: string, pct: number, assetCat = "EC"): NportHolding => ({ name, cusip: null, pct, assetCat, country: "US" });

describe("holdingWeights / overlapPct", () => {
  it("matches the same company written differently and ignores cash", () => {
    const a = holdingWeights([h("NVIDIA Corp", 50), h("Broadcom Inc", 30), h("Money market", 20, "STIV")]);
    const b = holdingWeights([h("NVIDIA CORPORATION", 40), h("Advanced Micro Devices Inc", 60)]);
    expect(a.get("NVIDIA")).toBeCloseTo(50 / 80);
    // Shared: NVIDIA min(0.625, 0.4) = 0.4.
    expect(overlapPct(a, b)).toBeCloseTo(40);
    expect(overlapPct(a, a)).toBeCloseTo(100);
  });
});

describe("chooseAlternatives", () => {
  it("keeps close, cheaper funds, closest first", () => {
    const picks = chooseAlternatives(0.0057, [
      { ticker: "SMH", ratio: 0.0035, overlap: 70 },
      { ticker: "SOXX", ratio: 0.0034, overlap: 75 },
      { ticker: "VGT", ratio: 0.0009, overlap: 30 }, // too different
      { ticker: "XYZ", ratio: 0.0055, overlap: 90 }, // barely cheaper
    ]);
    expect(picks.map((p) => p.ticker)).toEqual(["SOXX", "SMH"]);
  });

  it("suggests the cheapest trust holding the same asset", () => {
    const gold = sameAssetFunds("gold").filter((f) => f.ticker !== "GLD").map((f) => ({ ...f, overlap: null }));
    const picks = chooseAlternatives(0.004, gold);
    expect(picks[0].ticker).toBe("IAUM");
    expect(chooseAlternatives(0.0009, gold.filter((f) => f.ticker !== "IAUM"))).toEqual([]);
  });
});

describe("published fees", () => {
  it("covers gold and crypto trusts", () => {
    expect(publishedFee("IAUM")).toBe(0.0009);
    expect(assetOf("iaum")).toBe("gold");
    expect(assetOf("SPY")).toBeNull();
  });
});
