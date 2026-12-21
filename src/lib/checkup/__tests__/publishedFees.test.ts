import { describe, expect, it } from "vitest";
import { publishedFee } from "../publishedFees";

describe("publishedFee", () => {
  it("covers the funds the SEC lookup can't read", () => {
    expect(publishedFee("SPY")).toBe(0.000945);
    expect(publishedFee(" dia ")).toBe(0.0016);
    expect(publishedFee("MDY")).toBe(0.0023);
  });
  it("leaves everything else to the SEC lookup", () => {
    expect(publishedFee("VOO")).toBeNull();
  });
});
