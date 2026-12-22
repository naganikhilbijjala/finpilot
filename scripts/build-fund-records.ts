// Builds src/data/fundRecords.json from the SEC's prospectus risk/return data sets.
//
//   SEC_USER_AGENT="finpilot you@example.com" npm run data:fund-records [-- --year 2025]
//
// Downloads every monthly/quarterly set filed after the target year (prospectuses
// filed during 2026 report returns through 2025-12-31), several hundred MB in
// all; they're cached in the system temp folder between runs. Re-run once a
// year, after most funds have updated their prospectus (by about October).

import { spawn } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import {
  calendarYearsTo,
  RiskReturnBuilder,
  SP500_CALENDAR,
  type ClassInfo,
  type NumRow,
} from "../src/lib/funds/riskReturn";

const UA = process.env.SEC_USER_AGENT?.trim();
if (!UA) throw new Error('Set SEC_USER_AGENT, e.g. "finpilot you@example.com"');
const yearArg = process.argv.indexOf("--year");
const YEAR = yearArg > 0 ? Number(process.argv[yearArg + 1]) : new Date().getFullYear() - 1;
const AS_OF = `${YEAR}1231`;
const CACHE = path.join(tmpdir(), "finpilot-fund-records");
const BASE = "https://www.sec.gov";
mkdirSync(CACHE, { recursive: true });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function get(url: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": UA! } });
    if (res.ok) return res;
    if (attempt >= 3 || (res.status !== 429 && res.status < 500)) throw new Error(`${res.status} for ${url}`);
    await sleep(5000 * (attempt + 1));
  }
}

async function download(url: string): Promise<string> {
  const file = path.join(CACHE, path.basename(url));
  if (existsSync(file)) return file;
  console.log(`Downloading ${path.basename(url)}...`);
  const res = await get(url);
  await pipeline(Readable.fromWeb(res.body as never), createWriteStream(`${file}.part`));
  await import("node:fs/promises").then((fs) => fs.rename(`${file}.part`, file));
  return file;
}

/** Lines of one file inside a zip, via the system `unzip`. */
async function* zipLines(zip: string, member: string): AsyncGenerator<string> {
  const child = spawn("unzip", ["-p", zip, member]);
  const rl = createInterface({ input: child.stdout, crlfDelay: Infinity });
  for await (const line of rl) yield line;
}

async function* tsv(zip: string, member: string): AsyncGenerator<Record<string, string>> {
  let header: string[] | null = null;
  for await (const line of zipLines(zip, member)) {
    const cells = line.split("\t");
    if (!header) header = cells;
    else yield Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ""]));
  }
}

/** Minimal CSV parser for the series/class list (quoted fields may contain commas). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') ((cell += '"'), i++);
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") (row.push(cell), (cell = ""));
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      (row.push(cell), rows.push(row), (row = []), (cell = ""));
    } else cell += ch;
  }
  if (cell || row.length) (row.push(cell), rows.push(row));
  return rows;
}

async function main() {
  const page = await (await get(`${BASE}/dera/data/mutual-fund-prospectus-risk-return-summary-data-sets`)).text();
  const sets = [...new Set([...page.matchAll(/href="([^"]+_rr1\.zip)"/g)].map((m) => m[1]))].filter((href) => {
    const name = path.basename(href);
    return name.startsWith(String(YEAR + 1)); // 2026q1_rr1.zip, 2026-10_rr1.zip...
  });
  if (sets.length === 0) throw new Error(`No data sets filed in ${YEAR + 1} yet`);

  const builder = new RiskReturnBuilder(AS_OF);
  for (const href of sets) {
    const zip = await download(new URL(href, BASE).toString());
    const filed = new Map<string, string>();
    for await (const r of tsv(zip, "sub.tsv")) filed.set(r.adsh, r.filed);
    let n = 0;
    for await (const r of tsv(zip, "num.tsv")) {
      const row: NumRow = {
        adsh: r.adsh,
        tag: r.tag,
        ddate: r.ddate,
        qtrs: r.qtrs,
        cls: r.class,
        otherdims: r.otherdims,
        value: r.value,
      };
      builder.add(row, filed.get(r.adsh) ?? "");
      n++;
    }
    console.log(`${path.basename(zip)}: ${n.toLocaleString()} rows`);
  }

  // Names and tickers for every share class.
  const csvText = await (
    await get(
      `${BASE}/files/investment/data/other/investment-company-series-class-information/investment-company-series-class-${YEAR + 1}.csv`,
    )
  ).text();
  const [head, ...rows] = parseCsv(csvText.replace(/^\uFEFF/, ""));
  const col = (name: string) => head.indexOf(name);
  const [sId, sName, cId, cTicker] = [col("Series ID"), col("Series Name"), col("Class ID"), col("Class Ticker")];
  const info: ClassInfo[] = rows
    .filter((r) => r[cId])
    .map((r) => ({
      seriesId: r[sId],
      seriesName: r[sName],
      classId: r[cId],
      ticker: (r[cTicker] ?? "").trim().toUpperCase(),
    }));

  const bad = builder.mismatches();
  if (bad.length) console.warn(`${bad.length} share classes dropped: 1-year return doesn't match their ${YEAR} bar`);
  builder.dropClasses(bad);
  const sp500 = builder.sp500();
  const funds = builder.build(info);

  // Check the S&P 500 calendar-year table against the Vanguard 500 Index Fund (VFIAX).
  const vfiax = info.find((c) => c.ticker === "VFIAX");
  const bars = vfiax ? builder.annualFor(vfiax.classId) : null;
  for (const [year, v] of bars ?? []) {
    const sp = SP500_CALENDAR[year];
    if (sp !== undefined && Math.abs(v - sp) > 0.002) console.warn(`S&P 500 ${year}: table ${sp}, VFIAX ${v}`);
  }
  if (sp500.r1 !== null && Math.abs(sp500.r1 - SP500_CALENDAR[YEAR]) > 0.001) {
    console.warn(`S&P 500 ${YEAR}: funds report ${sp500.r1}, table has ${SP500_CALENDAR[YEAR]}`);
  }

  const out = {
    asOf: `${YEAR}-12-31`,
    generatedAt: new Date().toISOString().slice(0, 10),
    sources: sets.map((s) => path.basename(s)),
    sp500,
    sp500Years: Object.fromEntries(Object.entries(SP500_CALENDAR).filter(([y]) => Number(y) <= YEAR)),
    calendarYears: calendarYearsTo(YEAR),
    funds,
  };
  const target = path.join(process.cwd(), "src/data/fundRecords.json");
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, JSON.stringify(out));
  console.log(`S&P 500 to ${out.asOf}: 1y ${sp500.r1}, 5y ${sp500.r5}, 10y ${sp500.r10}`);
  console.log(`${funds.length.toLocaleString()} funds written to ${target}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
