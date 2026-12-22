import type { PricePoint } from "@/lib/market/parse";

/** Yahoo's S&P 500 total-return index (dividends reinvested), the yardstick for the year so far. */
export const SP500_TR = "^SP500TR";

export interface YearToDate {
  /** Total return since the last close of the previous year, payouts included. */
  value: number;
  /** The latest close used, YYYY-MM-DD. */
  through: string;
}

/**
 * Return from the last close before `year` to the latest close, on adjusted
 * closes so dividends and fund distributions count as the investor's money.
 * Null when there's no close on both sides of the year start.
 */
export function yearToDate(points: PricePoint[], year: number): YearToDate | null {
  const start = `${year}-01-01`;
  let base: PricePoint | null = null;
  let last: PricePoint | null = null;
  for (const p of points) {
    if (!(p.adjclose > 0)) continue;
    if (p.date < start) base = p;
    else last = p;
  }
  if (!base || !last) return null;
  return { value: last.adjclose / base.adjclose - 1, through: last.date };
}
