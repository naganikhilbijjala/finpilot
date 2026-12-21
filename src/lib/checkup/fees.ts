// What your funds charge, in percent and in dollars, now and compounded.

/** Growth assumed before fees when projecting what fees cost over time. */
export const ASSUMED_GROWTH = 0.07;
export const PROJECTION_YEARS = 20;
/** What a broad, low-cost index fund typically charges, for comparison. */
export const LOW_COST_RATIO = 0.0005;
export const HIGH_RATIO = 0.005;
export const MODERATE_RATIO = 0.002;

export type FeeLevel = "low" | "moderate" | "high";
export const feeLevel = (ratio: number): FeeLevel =>
  ratio >= HIGH_RATIO ? "high" : ratio >= MODERATE_RATIO ? "moderate" : "low";

/**
 * Money lost to a fee over `years`: the gap between growing at `growth` and at
 * `growth - ratio`. Fees compound because the money paid never grows.
 */
export function compoundedCost(value: number, ratio: number, years = PROJECTION_YEARS, growth = ASSUMED_GROWTH): number {
  return value * ((1 + growth) ** years - (1 + growth - ratio) ** years);
}

export interface FundFeeInput {
  ticker: string;
  value: number;
  /** Null when no fee could be found. */
  ratio: number | null;
  periodEnd: string | null;
  /** Where the fee came from, when known. */
  source?: "sec" | "published";
}

export interface FeeRow extends FundFeeInput {
  annualCost: number | null;
  cost20: number | null;
  /** Saved over 20 years if this money were in a 0.05% fund instead (0 when already that cheap). */
  saving20: number | null;
  level: FeeLevel | null;
}

export interface FeeCheck {
  rows: FeeRow[];
  /** All invested money, stocks included (stocks charge no fund fee). */
  invested: number;
  fundValue: number;
  /** Funds whose fee is known. */
  knownValue: number;
  annualCost: number;
  /** Weighted over funds with a known fee. */
  fundRatio: number | null;
  /** Weighted over everything invested, counting stocks as 0%. */
  portfolioRatio: number | null;
  cost20: number;
  saving20: number;
  unknown: string[];
}

export function feeCheck(funds: FundFeeInput[], invested: number): FeeCheck {
  const rows: FeeRow[] = funds
    .filter((f) => f.value > 0)
    .map((f) => {
      if (f.ratio === null) return { ...f, annualCost: null, cost20: null, saving20: null, level: null };
      const cost20 = compoundedCost(f.value, f.ratio);
      return {
        ...f,
        annualCost: f.value * f.ratio,
        cost20,
        saving20: f.ratio > LOW_COST_RATIO ? cost20 - compoundedCost(f.value, LOW_COST_RATIO) : 0,
        level: feeLevel(f.ratio),
      };
    })
    .sort((a, b) => (b.annualCost ?? -1) - (a.annualCost ?? -1));

  const known = rows.filter((r) => r.ratio !== null);
  const knownValue = known.reduce((s, r) => s + r.value, 0);
  const annualCost = known.reduce((s, r) => s + (r.annualCost ?? 0), 0);
  return {
    rows,
    invested,
    fundValue: rows.reduce((s, r) => s + r.value, 0),
    knownValue,
    annualCost,
    fundRatio: knownValue > 0 ? annualCost / knownValue : null,
    portfolioRatio: invested > 0 && known.length ? annualCost / invested : null,
    cost20: known.reduce((s, r) => s + (r.cost20 ?? 0), 0),
    saving20: known.reduce((s, r) => s + (r.saving20 ?? 0), 0),
    unknown: rows.filter((r) => r.ratio === null).map((r) => r.ticker),
  };
}
