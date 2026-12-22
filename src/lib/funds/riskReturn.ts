// Fund track records from the SEC's "Mutual Fund Prospectus Risk/Return
// Summary" data sets: every open-end fund and ETF prospectus, as XBRL, in
// monthly bulk files. Each prospectus reports the fund's average annual
// returns over 1, 5 and 10 years to the last calendar year end, after fees,
// plus a bar chart of up to ten calendar-year returns. Because every fund
// reports to the same December 31, they compare fairly.
//
// scripts/build-fund-records.ts downloads the files and uses this module to
// boil them down to src/data/fundRecords.json.

export interface NumRow {
  adsh: string;
  tag: string;
  ddate: string;
  qtrs: string;
  cls: string;
  otherdims: string;
  value: string;
}

export interface ClassInfo {
  seriesId: string;
  seriesName: string;
  classId: string;
  ticker: string;
}

export type FundCategory = "us" | "intl" | "bond" | "allocation";

export interface FundRecord {
  /** SEC series id. */
  id: string;
  name: string;
  /** The share class shown: the cheapest one with a ticker. */
  ticker: string;
  /** Every share class ticker, for search. */
  tickers: string[];
  category: FundCategory;
  /** Net expense ratio as a fraction. */
  fee: number | null;
  /** Average annual return after fees, as a fraction; null if the fund is younger. */
  r1: number | null;
  r5: number | null;
  r10: number | null;
  /**
   * Return in each calendar year, newest first, matching FundRecordsFile.calendarYears;
   * null for years before the fund started (or missing from its prospectus).
   */
  annual: (number | null)[];
  /** Calendar years in the bar chart, and how many of them beat the S&P 500. */
  years: number;
  beat: number;
  /** 2x/3x or inverse daily funds: their returns aren't comparable with normal funds. */
  leveraged: boolean;
}

export interface FundRecordsFile {
  asOf: string;
  generatedAt: string;
  sources: string[];
  sp500: { r1: number | null; r5: number | null; r10: number | null };
  sp500Years: Record<string, number>;
  /** The years of FundRecord.annual, newest first. */
  calendarYears: number[];
  funds: FundRecord[];
}

/**
 * S&P 500 total return by calendar year, dividends reinvested. The build
 * script checks these against the Vanguard 500 Index Fund's own bar chart.
 */
export const SP500_CALENDAR: Record<number, number> = {
  2015: 0.0138,
  2016: 0.1196,
  2017: 0.2183,
  2018: -0.0438,
  2019: 0.3149,
  2020: 0.184,
  2021: 0.2871,
  2022: -0.1811,
  2023: 0.2629,
  2024: 0.2502,
  2025: 0.1788,
};

/** The ten calendar years shown for each fund, newest first. */
export const calendarYearsTo = (year: number) => Array.from({ length: 10 }, (_, i) => year - i);

export function parseDims(otherdims: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of otherdims.split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i)] = part.slice(i + 1);
  }
  return out;
}

const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** "SP500Index", "SAndP500Index", "index_SP_500_Index_reflects_no_deduction..." but not price-only or variants. */
export function isSp500Label(label: string): boolean {
  const n = norm(label).replace(/^INDEX/, "");
  const m = n.match(/^(?:THE)?(?:SANDP|SP|STANDARDANDPOORS|STANDARDPOORS)500(?:TOTALRETURN)?INDEX(.*)$/);
  return Boolean(m) && (m![1] === "" || m![1].startsWith("REFLECT") || m![1].startsWith("TR"));
}

const QTRS: Record<string, "r1" | "r5" | "r10"> = { "4": "r1", "20": "r5", "40": "r10" };
/**
 * Beyond these a figure is a filing mistake (usually a percent typed where a
 * fraction belongs: 9.37 for 9.37%), not a return. Dropped, not guessed at.
 */
const PLAUSIBLE: Record<"r1" | "r5" | "r10", number> = { r1: 3, r5: 1, r10: 1 };

interface ClassState {
  returns: { filed: string; r1: number | null; r5: number | null; r10: number | null } | null;
  annual: { filed: string; byYear: Map<number, number> } | null;
  fee: { filed: string; value: number; net: boolean } | null;
}

/** Collects rows from any number of data sets, keeping each share class's latest filing. */
export class RiskReturnBuilder {
  private classes = new Map<string, ClassState>();
  private sp = { r1: new Map<number, number>(), r5: new Map<number, number>(), r10: new Map<number, number>() };
  constructor(private readonly asOf: string) {}

  private state(cls: string): ClassState {
    let s = this.classes.get(cls);
    if (!s) this.classes.set(cls, (s = { returns: null, annual: null, fee: null }));
    return s;
  }

  add(row: NumRow, filed: string): void {
    const value = Number(row.value);
    if (!Number.isFinite(value)) return;
    const dims = parseDims(row.otherdims);
    const measure = dims.PerformanceMeasure;
    // The Class dimension marks a fund's own figures; index rows can carry a
    // class in the separate column (Fidelity) but never in the dimensions.
    const cls = dims.Class ?? (row.tag === "AvgAnnlRtrPct" ? undefined : row.cls || undefined);

    // Returns are always to the last calendar year end, but some funds date the
    // figures with the prospectus date instead (Fidelity: 2026-04-30). Anything
    // filed after the year end is taken as of it; the build checks the 1-year
    // figure against the calendar-year bar.
    if (row.tag === "AvgAnnlRtrPct" && row.ddate >= this.asOf) {
      const key = QTRS[row.qtrs];
      if (!key) return;
      if (!cls) {
        // Index rows: only the S&P 500, to measure every fund against.
        if (measure && isSp500Label(measure)) {
          const v = Math.round(value * 10000) / 10000;
          this.sp[key].set(v, (this.sp[key].get(v) ?? 0) + 1);
        }
        return;
      }
      // Before taxes; ETFs also report "based on NAV" (and on market price, which we skip).
      if (measure && !/BEFORETAX|BASEDONNAV|^NAV/i.test(measure)) return; // after-tax or index rows tied to a class
      if (value <= -1 || value > PLAUSIBLE[key]) return;
      const s = this.state(cls);
      if (!s.returns || filed > s.returns.filed) s.returns = { filed, r1: null, r5: null, r10: null };
      if (filed === s.returns.filed && s.returns[key] === null) s.returns[key] = value;
      return;
    }

    if (row.tag === "AnnlRtrPct" && cls && row.qtrs === "4" && row.ddate.endsWith("1231") && !measure) {
      const year = Number(row.ddate.slice(0, 4));
      if (year > Number(this.asOf.slice(0, 4)) || value <= -1 || value > PLAUSIBLE.r1) return;
      const s = this.state(cls);
      if (!s.annual || filed > s.annual.filed) s.annual = { filed, byYear: new Map() };
      if (filed === s.annual.filed && !s.annual.byYear.has(year)) s.annual.byYear.set(year, value);
      return;
    }

    if ((row.tag === "NetExpensesOverAssets" || row.tag === "ExpensesOverAssets") && cls && value >= 0 && value < 0.1) {
      const net = row.tag === "NetExpensesOverAssets";
      const s = this.state(cls);
      if (!s.fee || filed > s.fee.filed || (filed === s.fee.filed && net && !s.fee.net)) s.fee = { filed, value, net };
    }
  }

  /** The most common S&P 500 figure funds reported for each period. */
  sp500(): FundRecordsFile["sp500"] {
    const mode = (m: Map<number, number>) => [...m].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    return { r1: mode(this.sp.r1), r5: mode(this.sp.r5), r10: mode(this.sp.r10) };
  }

  /** Share classes whose 1-year return disagrees with their own bar for the year (a sign of a mis-dated figure). */
  mismatches(): string[] {
    const year = Number(this.asOf.slice(0, 4));
    const out: string[] = [];
    for (const [cls, s] of this.classes) {
      const bar = s.annual?.byYear.get(year);
      if (s.returns?.r1 != null && bar !== undefined && Math.abs(s.returns.r1 - bar) > 0.005) out.push(cls);
    }
    return out;
  }

  /** Drops classes whose figures fail the check above. */
  dropClasses(ids: string[]): void {
    for (const id of ids) {
      const s = this.classes.get(id);
      if (s) s.returns = null;
    }
  }

  annualFor(cls: string): Map<number, number> | null {
    return this.classes.get(cls)?.annual?.byYear ?? null;
  }

  build(info: ClassInfo[]): FundRecord[] {
    const bySeries = new Map<string, ClassInfo[]>();
    for (const c of info) {
      if (!c.ticker) continue; // can't be bought directly (insurance and retirement-plan classes)
      const list = bySeries.get(c.seriesId) ?? [];
      list.push(c);
      bySeries.set(c.seriesId, list);
    }

    const funds: FundRecord[] = [];
    for (const [id, classes] of bySeries) {
      const withReturns = classes
        .map((c) => ({ c, s: this.classes.get(c.classId) }))
        .filter((x) => x.s?.returns && x.s.returns.r1 !== null);
      if (withReturns.length === 0) continue;
      // Show the class with the longest record, then the cheapest.
      const periods = (x: (typeof withReturns)[number]) =>
        [x.s!.returns!.r1, x.s!.returns!.r5, x.s!.returns!.r10].filter((v) => v !== null).length;
      withReturns.sort(
        (a, b) => periods(b) - periods(a) || (a.s!.fee?.value ?? Infinity) - (b.s!.fee?.value ?? Infinity),
      );
      const { c, s } = withReturns[0];
      const r = s!.returns!;

      // Calendar years: the bar chart, from this class if it has one, else the longest one in the fund.
      const annual =
        s!.annual && s!.annual.byYear.size > 0
          ? s!.annual
          : classes
              .map((x) => this.classes.get(x.classId)?.annual)
              .filter((a): a is NonNullable<typeof a> => Boolean(a))
              .sort((a, b) => b.byYear.size - a.byYear.size)[0];
      const calendar = calendarYearsTo(Number(this.asOf.slice(0, 4)));
      const annualList = calendar.map((y) => {
        const v = annual?.byYear.get(y);
        return v === undefined ? null : Math.round(v * 10000) / 10000;
      });
      let years = 0;
      let beat = 0;
      for (const [year, v] of annual?.byYear ?? []) {
        const sp = SP500_CALENDAR[year];
        if (sp === undefined) continue;
        years++;
        if (v > sp) beat++;
      }

      funds.push({
        id,
        name: c.seriesName,
        ticker: c.ticker,
        tickers: [...new Set(classes.map((x) => x.ticker))].sort(),
        category: categoryOf(c.seriesName),
        fee: s!.fee?.value ?? null,
        r1: r.r1,
        r5: r.r5,
        r10: r.r10,
        annual: annualList,
        years,
        beat,
        leveraged: isLeveraged(c.seriesName),
      });
    }
    return funds.sort((a, b) => a.name.localeCompare(b.name));
  }
}

/** Leveraged or inverse daily funds, by name: "Direxion Daily Semiconductor Bull 3X", "ProShares UltraPro QQQ". */
export function isLeveraged(name: string): boolean {
  const n = ` ${name.toUpperCase()} `;
  // "Ultra" alone is also an ordinary bond style ("Ultra-Short Bond"); only ProShares/ProFunds use it for leverage.
  if (/\b(PROSHARES|PROFUND)/.test(n) && /ULTRA|\bSHORT\b/.test(n)) return true;
  return /\b(-?[1-4](\.\d+)?X|LEVERAGED|LEVERAGE|INVERSE|BEAR)\b/.test(n);
}

/** A rough category from the fund's name; good enough to compare like with like. */
export function categoryOf(name: string): FundCategory {
  const n = ` ${name.toUpperCase()} `;
  if (
    /\b(TARGET|RETIREMENT \d|\b20[2-7]\d\b|BALANCED|ALLOCATION|LIFESTRATEGY|MULTI-ASSET|MULTI ASSET|CONSERVATIVE|MODERATE)\b/.test(
      n,
    )
  ) {
    return "allocation";
  }
  const stockIncome = /\b(EQUITY INCOME|DIVIDEND|GROWTH AND INCOME|GROWTH & INCOME|PREMIUM INCOME)\b/.test(n);
  if (
    !stockIncome &&
    /\b(BOND|INCOME|MUNICIPAL|MUNI|TREASURY|GOVERNMENT|GOVT|CREDIT|FIXED|MONEY MARKET|CASH|DURATION|MORTGAGE|LOAN|TIPS|INFLATION|AGGREGATE|YIELD|DEBT|CORPORATE)\b/.test(
      n,
    )
  ) {
    return "bond";
  }
  if (
    /\b(INTERNATIONAL|INTL|GLOBAL|WORLD|EMERGING|EUROPE|EUROPEAN|JAPAN|CHINA|INDIA|ASIA|PACIFIC|LATIN|FOREIGN|EX-US|EX US|EAFE|DEVELOPED)\b/.test(
      n,
    )
  ) {
    return "intl";
  }
  return "us";
}
