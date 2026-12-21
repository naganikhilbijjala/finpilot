// Cheaper funds that hold much the same thing. For a fund charging a
// noticeable fee, compare its actual holdings (from its SEC N-PORT filing)
// with a pool of low-cost index ETFs, and suggest the closest cheaper ones.
// Gold, silver and crypto trusts file no holdings: those compare by asset.

import { nameKey } from "@/lib/exposure/names";
import type { NportHolding } from "@/lib/exposure/nport";

/** Funds below this already cost little; no suggestions. */
export const SUGGEST_FROM_RATIO = 0.002;
/** An alternative must hold at least this much the same (percent). */
export const MIN_OVERLAP_PCT = 50;
/** ...and be at least this much cheaper (0.05 percentage points). */
export const MIN_SAVING_RATIO = 0.0005;
export const MAX_SUGGESTIONS = 2;

/**
 * Low-cost index ETFs anyone can buy at any broker: broad market, styles,
 * sizes, every sector and international. Bond funds are left out: their
 * holdings lists are huge and overlap by issuer says little.
 */
export const CANDIDATES: readonly string[] = [
  "VOO",
  "VTI",
  "SCHB",
  "VUG",
  "SCHG",
  "QQQM",
  "VTV",
  "SCHD",
  "VYM",
  "VO",
  "VB",
  "IJH",
  "IJR",
  "VGT",
  "XLK",
  "SMH",
  "SOXX",
  "VHT",
  "VFH",
  "VDE",
  "VIS",
  "VCR",
  "VDC",
  "VPU",
  "VNQ",
  "VOX",
  "VAW",
  "VXUS",
  "VEA",
  "VWO",
];

const SKIP_CATEGORIES = new Set(["STIV", "DE"]);

/** Share of the fund in each company, keyed by normalised issuer name; sums to 1. */
export function holdingWeights(holdings: NportHolding[]): Map<string, number> {
  const weights = new Map<string, number>();
  let total = 0;
  for (const h of holdings) {
    if (!(h.pct > 0) || (h.assetCat && SKIP_CATEGORIES.has(h.assetCat))) continue;
    const key = nameKey(h.name);
    if (!key) continue;
    weights.set(key, (weights.get(key) ?? 0) + h.pct);
    total += h.pct;
  }
  if (total > 0) for (const [k, w] of weights) weights.set(k, w / total);
  return weights;
}

/** Percent of money in the same companies: sum of the smaller weight of each. */
export function overlapPct(a: Map<string, number>, b: Map<string, number>): number {
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  let shared = 0;
  for (const [k, w] of small) shared += Math.min(w, large.get(k) ?? 0);
  return shared * 100;
}

export interface Alternative {
  ticker: string;
  ratio: number;
  /** Percent of holdings in common; null for same-asset trusts (100% the same thing). */
  overlap: number | null;
}

/** The closest cheaper options: most overlap first, then cheapest. */
export function chooseAlternatives(ratio: number, options: Alternative[]): Alternative[] {
  return options
    .filter((o) => o.ratio <= ratio - MIN_SAVING_RATIO && (o.overlap === null || o.overlap >= MIN_OVERLAP_PCT))
    .sort((x, y) => (y.overlap ?? 100) - (x.overlap ?? 100) || x.ratio - y.ratio)
    .slice(0, MAX_SUGGESTIONS);
}
