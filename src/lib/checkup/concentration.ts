// Plain-language warnings about risk hidden in a portfolio, using look-through
// exposure (funds split into what they hold), so "Nvidia is 18% of your money"
// counts the Nvidia inside VOO and QQQ too.

import type { Breakdowns } from "@/lib/exposure/classify";
import { INTERNATIONAL_UNCLASSIFIED, NON_STOCK_SECTORS, UNCLASSIFIED } from "@/lib/exposure/classify";
import type { Exposure } from "@/lib/exposure/lookthrough";

export const COMPANY_WARN_PCT = 10;
export const COMPANY_HIGH_PCT = 20;
export const TOP5_WARN_PCT = 40;
export const SECTOR_WARN_PCT = 40;
export const OVERLAP_WARN_PCT = 50;
/** Funds smaller than this share of the portfolio aren't worth an overlap warning. */
const MIN_FUND_PCT = 2;

export type Severity = "high" | "medium" | "info";

export type ConcentrationWarning =
  | {
      kind: "company";
      severity: Severity;
      name: string;
      ticker: string | null;
      pct: number;
      /** Share held directly vs through funds, in percent of the portfolio. */
      directPct: number;
      viaFunds: { fund: string; pct: number }[];
    }
  | { kind: "top5"; severity: Severity; pct: number; names: string[] }
  | { kind: "sector"; severity: Severity; sector: string; pct: number; top: string[] }
  | { kind: "overlap"; severity: Severity; a: string; b: string; pct: number };

export interface ConcentrationCheck {
  warnings: ConcentrationWarning[];
  /** Largest single company, for the all-clear message. */
  largest: { name: string; pct: number } | null;
}

const NON_SECTORS = new Set([UNCLASSIFIED, INTERNATIONAL_UNCLASSIFIED, ...NON_STOCK_SECTORS]);

/**
 * How much two funds hold the same things: the sum over companies of the
 * smaller of the two weights (100% = identical, 0% = nothing in common).
 */
export function fundOverlaps(exposure: Exposure): { a: string; b: string; pct: number }[] {
  const fundValue = new Map(exposure.funds.filter((f) => f.status !== "unavailable").map((f) => [f.ticker, f.value]));
  const weights = new Map<string, Map<string, number>>();
  for (const row of exposure.rows) {
    if (row.kind !== "company") continue;
    for (const s of row.sources) {
      const total = s.fund ? fundValue.get(s.fund) : undefined;
      if (!s.fund || !total) continue;
      const w = weights.get(s.fund) ?? new Map<string, number>();
      w.set(row.key, (w.get(row.key) ?? 0) + s.value / total);
      weights.set(s.fund, w);
    }
  }

  const big = [...weights.keys()].filter((f) => ((fundValue.get(f) ?? 0) / exposure.total) * 100 >= MIN_FUND_PCT).sort();
  const out: { a: string; b: string; pct: number }[] = [];
  for (let i = 0; i < big.length; i++) {
    for (let j = i + 1; j < big.length; j++) {
      const wa = weights.get(big[i])!;
      const wb = weights.get(big[j])!;
      let shared = 0;
      for (const [key, x] of wa) shared += Math.min(x, wb.get(key) ?? 0);
      out.push({ a: big[i], b: big[j], pct: shared * 100 });
    }
  }
  return out.sort((x, y) => y.pct - x.pct);
}

export function concentrationCheck(exposure: Exposure, breakdowns: Breakdowns | null): ConcentrationCheck {
  const warnings: ConcentrationWarning[] = [];
  const total = exposure.total;
  if (total <= 0) return { warnings, largest: null };
  const pctOf = (v: number) => (v / total) * 100;

  const companies = exposure.rows.filter((r) => r.kind === "company").sort((a, b) => b.value - a.value);
  for (const r of companies) {
    if (r.pct < COMPANY_WARN_PCT) break;
    const direct = r.sources.filter((s) => s.fund === null).reduce((s, x) => s + x.value, 0);
    warnings.push({
      kind: "company",
      severity: r.pct >= COMPANY_HIGH_PCT ? "high" : "medium",
      name: r.name,
      ticker: r.ticker,
      pct: r.pct,
      directPct: pctOf(direct),
      viaFunds: r.sources.filter((s) => s.fund !== null).map((s) => ({ fund: s.fund as string, pct: pctOf(s.value) })),
    });
  }

  const top5 = companies.slice(0, 5);
  const top5Pct = top5.reduce((s, r) => s + r.pct, 0);
  if (top5.length === 5 && top5Pct >= TOP5_WARN_PCT) {
    warnings.push({ kind: "top5", severity: "medium", pct: top5Pct, names: top5.map((r) => r.ticker ?? r.name) });
  }

  for (const s of breakdowns?.sectors ?? []) {
    if (NON_SECTORS.has(s.key) || s.pct < SECTOR_WARN_PCT) continue;
    warnings.push({ kind: "sector", severity: "medium", sector: s.label, pct: s.pct, top: s.top.slice(0, 3).map((t) => t.label) });
  }

  for (const o of fundOverlaps(exposure)) {
    if (o.pct < OVERLAP_WARN_PCT) break;
    warnings.push({ kind: "overlap", severity: "info", ...o });
  }

  const order: Record<Severity, number> = { high: 0, medium: 1, info: 2 };
  warnings.sort((a, b) => order[a.severity] - order[b.severity]);
  return { warnings, largest: companies[0] ? { name: companies[0].ticker ?? companies[0].name, pct: companies[0].pct } : null };
}
