import "server-only";
import { unstable_cache } from "next/cache";
import { memo } from "@/lib/cache/memo";
import { normalizeTicker } from "@/lib/exposure/names";
import { publishedFee } from "./publishedFees";
import { classIdsInHeader, parseExpenseRatios } from "@/lib/sec/expenseRatios";
import { secFetch } from "@/lib/sec/client";

// Expense ratios straight from each fund's latest SEC shareholder report.
// Lookups are cached hard: a filed report never changes, and a fund family's
// list of reports only grows twice a year.

const DAY_S = 24 * 60 * 60;
/** Annual and semi-annual reports: the newest is never more than ~8 months old. */
const LOOKBACK_DAYS = 400;
/** Big fund families (iShares) file dozens of reports a year; stop after this many. */
const MAX_REPORTS = 80;

const pad = (cik: number) => String(cik).padStart(10, "0");
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

/** Fund ticker -> [SEC fund family id, share class id], from the SEC's mutual fund and ETF list. */
const fetchFundClasses = unstable_cache(
  async (): Promise<[string, number, string][]> => {
    const body = (await (await secFetch("https://www.sec.gov/files/company_tickers_mf.json")).json()) as {
      fields?: string[];
      data?: unknown[][];
    };
    const col = (name: string) => body.fields?.indexOf(name) ?? -1;
    const [cikCol, classCol, symbolCol] = [col("cik"), col("classId"), col("symbol")];
    if (cikCol < 0 || classCol < 0 || symbolCol < 0) throw new Error("SEC fund ticker file changed shape");
    const rows: [string, number, string][] = [];
    for (const row of body.data ?? []) {
      const [cik, classId, symbol] = [row[cikCol], row[classCol], row[symbolCol]];
      if (typeof cik === "number" && typeof classId === "string" && typeof symbol === "string") {
        rows.push([normalizeTicker(symbol), cik, classId]);
      }
    }
    return rows;
  },
  ["sec-fund-classes-v1"],
  { revalidate: DAY_S }
);

const classMemo = memo<Map<string, { cik: number; classId: string }>>(DAY_S * 1000);
const loadFundClasses = () =>
  classMemo.get("all", async () => new Map((await fetchFundClasses()).map(([t, cik, classId]) => [t, { cik, classId }])));

interface FilingPage {
  form?: string[];
  filingDate?: string[];
  accessionNumber?: string[];
}

/** For one fund family: share class -> accession of the newest report covering it. */
const fetchReportIndex = unstable_cache(
  async (cik: number): Promise<[string, string][]> => {
    const since = daysAgo(LOOKBACK_DAYS);
    const body = (await (await secFetch(`https://data.sec.gov/submissions/CIK${pad(cik)}.json`)).json()) as {
      filings?: { recent?: FilingPage; files?: { name: string; filingTo: string }[] };
    };
    const pages: FilingPage[] = [body.filings?.recent ?? {}];
    for (const file of body.filings?.files ?? []) {
      if (file.filingTo < since) continue;
      pages.push((await (await secFetch(`https://data.sec.gov/submissions/${file.name}`)).json()) as FilingPage);
    }

    const reports: { accession: string; filedAt: string }[] = [];
    for (const page of pages) {
      (page.form ?? []).forEach((form, i) => {
        const filedAt = page.filingDate?.[i] ?? "";
        const accession = page.accessionNumber?.[i];
        if ((form === "N-CSR" || form === "N-CSRS") && accession && filedAt >= since) reports.push({ accession, filedAt });
      });
    }
    reports.sort((a, b) => b.filedAt.localeCompare(a.filedAt));

    const newest = new Map<string, string>();
    for (const { accession } of reports.slice(0, MAX_REPORTS)) {
      const folder = `https://www.sec.gov/Archives/edgar/data/${cik}/${accession.replace(/-/g, "")}`;
      try {
        const header = await (await secFetch(`${folder}/${accession}-index-headers.html`)).text();
        for (const classId of classIdsInHeader(header)) if (!newest.has(classId)) newest.set(classId, accession);
      } catch {
        // One unreadable report doesn't sink the family; its funds fall to older reports.
      }
    }
    return [...newest];
  },
  ["sec-ncsr-index-v1"],
  { revalidate: 7 * DAY_S }
);

/** Expense ratio per share class in one report (a filed report never changes). */
const fetchReportRatios = unstable_cache(
  async (cik: number, accession: string): Promise<[string, number, string][]> => {
    const folder = `https://www.sec.gov/Archives/edgar/data/${cik}/${accession.replace(/-/g, "")}`;
    const index = (await (await secFetch(`${folder}/index.json`)).json()) as { directory?: { item?: { name: string }[] } };
    const instance = (index.directory?.item ?? []).map((i) => i.name).find((n) => n.endsWith("_htm.xml"));
    if (!instance) return [];
    const ratios = parseExpenseRatios(await (await secFetch(`${folder}/${instance}`)).text());
    return [...ratios].map(([classId, r]) => [classId, r.ratio, r.periodEnd]);
  },
  ["sec-ncsr-ratios-v1"],
  { revalidate: 365 * DAY_S }
);

const indexMemo = memo<Map<string, string>>(DAY_S * 1000);
const ratiosMemo = memo<Map<string, { ratio: number; periodEnd: string }>>(DAY_S * 1000);

export interface FundFee {
  ratio: number;
  /** End of the period the report covers; null for a published fee. */
  periodEnd: string | null;
  /** "sec": read from the fund's SEC report. "published": from the sponsor's site (see publishedFees). */
  source: "sec" | "published";
}

/**
 * A fund's expense ratio from its latest SEC report, or null when the SEC has
 * none for it. A few older funds the SEC can't give us (SPY, DIA, MDY) use the
 * sponsor's published fee instead.
 */
export async function expenseRatioFor(ticker: string): Promise<FundFee | null> {
  const published = publishedFee(ticker);
  if (published !== null) return { ratio: published, periodEnd: null, source: "published" };
  const fund = (await loadFundClasses()).get(normalizeTicker(ticker));
  if (!fund) return null;
  const index = await indexMemo.get(String(fund.cik), async () => new Map(await fetchReportIndex(fund.cik)));
  const accession = index.get(fund.classId);
  if (!accession) return null;
  const ratios = await ratiosMemo.get(
    accession,
    async () => new Map((await fetchReportRatios(fund.cik, accession)).map(([c, ratio, periodEnd]) => [c, { ratio, periodEnd }]))
  );
  const found = ratios.get(fund.classId);
  return found ? { ...found, source: "sec" } : null;
}
