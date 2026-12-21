/**
 * Fees for the few funds the SEC lookup can't read. These are older ETFs set up
 * as unit investment trusts, which don't file the reports that carry a
 * machine-readable expense ratio. Values are the gross expense ratios on the
 * sponsor's site; check them once a year (they rarely change).
 */
export const PUBLISHED_FEES_CHECKED = "2025-03";

const PUBLISHED: Record<string, number> = {
  SPY: 0.000945, // SPDR S&P 500 ETF Trust
  DIA: 0.0016, // SPDR Dow Jones Industrial Average ETF Trust
  MDY: 0.0023, // SPDR S&P MidCap 400 ETF Trust
};

export function publishedFee(ticker: string): number | null {
  return PUBLISHED[ticker.trim().toUpperCase()] ?? null;
}
