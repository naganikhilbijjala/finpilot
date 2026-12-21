// Your own portfolio on the same yardstick as the managers: annual return over
// the last 1, 3, 5 and 10 years against the S&P 500 (SPY, dividends included).
// Yours is time-weighted, so deposits and withdrawals don't count as gains.

import { WINDOW_YEARS, yearsBefore, type WindowStat } from "./clone";

export interface SinceStart {
  from: string;
  years: number;
  /** Total return since the first funded day, decimal. */
  total: number;
  bench: number;
  /** Per year; only when there's at least a year of history (a shorter return isn't annualised). */
  annual: number | null;
  benchAnnual: number | null;
}

export interface MyStanding {
  windows: WindowStat[];
  since: SinceStart | null;
  asOf: string;
}

const YEAR_MS = 365.25 * 86_400_000;
const yearsBetween = (a: string, b: string) => (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / YEAR_MS;

/**
 * `t` is your return index and `bench` SPY's total-return index, both aligned
 * to `dates`. A window is shown only when you were invested for all of it.
 */
export function myStanding(
  dates: string[],
  t: (number | null)[],
  firstIdx: number | null,
  bench: number[]
): MyStanding | null {
  const end = dates.length - 1;
  if (firstIdx === null || end <= firstIdx || t[end] === null || !bench[end]) return null;
  const tEnd = t[end] as number;

  const windows: WindowStat[] = [];
  for (const years of WINDOW_YEARS) {
    const from = yearsBefore(dates[end], years);
    let i = -1;
    while (i + 1 < dates.length && dates[i + 1] <= from) i++;
    if (i < firstIdx || t[i] === null || !bench[i]) continue;
    const clone = tEnd / (t[i] as number) - 1;
    const b = bench[end] / bench[i] - 1;
    windows.push({
      years,
      clone,
      bench: b,
      cloneAnnual: (1 + clone) ** (1 / years) - 1,
      benchAnnual: (1 + b) ** (1 / years) - 1,
    });
  }

  let since: SinceStart | null = null;
  const t0 = t[firstIdx];
  if (t0 !== null && bench[firstIdx]) {
    const years = yearsBetween(dates[firstIdx], dates[end]);
    const total = tEnd / t0 - 1;
    const b = bench[end] / bench[firstIdx] - 1;
    since = {
      from: dates[firstIdx],
      years,
      total,
      bench: b,
      annual: years >= 1 ? (1 + total) ** (1 / years) - 1 : null,
      benchAnnual: years >= 1 ? (1 + b) ** (1 / years) - 1 : null,
    };
  }
  return { windows, since, asOf: dates[end] };
}
