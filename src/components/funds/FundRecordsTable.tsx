"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { pct, signedPct } from "@/components/investors/format";
import { Card } from "@/components/ui/Card";
import { SortableTh, useSort } from "@/components/ui/SortableHeader";
import type { FundCategory, FundRecord, FundRecordsFile } from "@/lib/funds/riskReturn";

const PAGE = 50;
type Period = "r1" | "r5" | "r10";

const CATEGORIES: { key: FundCategory | "all"; label: string; noun: string }[] = [
  { key: "us", label: "US stock", noun: "US stock funds" },
  { key: "intl", label: "International", noun: "international funds" },
  { key: "bond", label: "Bond & income", noun: "bond and income funds" },
  { key: "allocation", label: "Mixed & target date", noun: "mixed and target-date funds" },
  { key: "all", label: "All", noun: "funds" },
];

const feePct = (ratio: number) =>
  ratio >= 0.001 ? `${(ratio * 100).toFixed(2)}%` : `${(ratio * 100).toFixed(3).replace(/0+$/, "")}%`;

/** The gap to the S&P 500 over the same period, as a green or red chip. */
function GapChip({ value, sp }: { value: number; sp: number | null | undefined }) {
  if (sp === null || sp === undefined) return null;
  const gap = value - sp;
  if (Math.abs(gap) < 0.0005) {
    return (
      <span className="inline-block rounded-full bg-gray-100 px-1.5 py-0.5 text-[11px] font-semibold text-gray-600">
        ≈ S&amp;P
      </span>
    );
  }
  return (
    <span
      className={`num inline-block whitespace-nowrap rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
        gap >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
      }`}
    >
      {signedPct(gap)}
    </span>
  );
}

function ReturnCell({ value, sp }: { value: number | null; sp: number | null }) {
  if (value === null) return <span className="text-xs text-gray-400">too new</span>;
  return (
    <div>
      <div className="num font-semibold text-gray-900">{pct(value)}</div>
      <GapChip value={value} sp={sp} />
    </div>
  );
}

/** The longest average the fund has: 10 years, else 5, else 1. */
function annualized(f: FundRecord, asOf: number): { value: number; period: Period; label: string } | null {
  if (f.r10 !== null) return { value: f.r10, period: "r10", label: `10 yrs, ${asOf - 9}–${String(asOf).slice(2)}` };
  if (f.r5 !== null) return { value: f.r5, period: "r5", label: `5 yrs, ${asOf - 4}–${String(asOf).slice(2)}` };
  if (f.r1 !== null) return { value: f.r1, period: "r1", label: `1 yr, ${asOf}` };
  return null;
}

/** One calendar year's return, with its gap to the S&P 500 that year. */
function YearCell({
  value,
  sp,
  empty = "—",
}: {
  value: number | null | undefined;
  sp: number | null | undefined;
  empty?: string;
}) {
  if (value === null || value === undefined) return <span className="text-xs text-gray-300">{empty}</span>;
  return (
    <div>
      <div className="num font-semibold text-gray-900">{pct(value)}</div>
      <GapChip value={value} sp={sp} />
    </div>
  );
}

interface YtdState {
  year: number | null;
  through: string | null;
  sp500: number | null;
  returns: Map<string, number | null>;
}

/**
 * This calendar year so far, which funds haven't reported yet: fetched from
 * daily prices for the rows on screen, in batches, and kept as you scroll.
 */
function useYearToDate(tickers: string[]): YtdState {
  const [state, setState] = useState<YtdState>({ year: null, through: null, sp500: null, returns: new Map() });
  const asked = useRef(new Set<string>());
  const key = tickers.join(",");
  useEffect(() => {
    const missing = tickers.filter((t) => !asked.current.has(t));
    if (missing.length === 0) return;
    missing.forEach((t) => asked.current.add(t));
    for (let i = 0; i < missing.length; i += 50) {
      const batch = missing.slice(i, i + 50);
      fetch(`/api/funds/ytd?tickers=${encodeURIComponent(batch.join(","))}`)
        .then((r) => (r.ok ? r.json() : null))
        .then(
          (
            body: {
              year: number;
              through: string | null;
              sp500: number | null;
              returns: Record<string, number>;
            } | null,
          ) => {
            setState((prev) => {
              const returns = new Map(prev.returns);
              for (const t of batch) returns.set(t, body?.returns[t] ?? null);
              return {
                year: body?.year ?? prev.year,
                through: body?.through ?? prev.through,
                sp500: body?.sp500 ?? prev.sp500,
                returns,
              };
            });
          },
        )
        .catch(() => {
          setState((prev) => {
            const returns = new Map(prev.returns);
            for (const t of batch) returns.set(t, null);
            return { ...prev, returns };
          });
        });
    }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}

const shortDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-xl border border-gray-200/80 bg-gray-50/60 p-4">
      <div className="text-xs font-medium uppercase tracking-wider text-gray-500">{label}</div>
      <div className="num mt-1 text-2xl font-semibold text-gray-900">{value}</div>
      <div className="mt-0.5 text-xs text-gray-500">{sub}</div>
    </div>
  );
}

/** Your held tickers, loaded after the table shows (needs your brokerage, which can take a moment). */
function useHeld(): string[] {
  const [held, setHeld] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    fetch("/api/funds/held")
      .then((r) => (r.ok ? r.json() : { tickers: [] }))
      .then((body: { tickers?: string[] }) => live && setHeld(body.tickers ?? []))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return held;
}

export function FundRecordsTable({ data, held: heldProp }: { data: FundRecordsFile; held?: string[] }) {
  const fetched = useHeld();
  const held = heldProp ?? fetched;
  const [category, setCategory] = useState<FundCategory | "all">("us");
  const [query, setQuery] = useState("");
  const [hideLeveraged, setHideLeveraged] = useState(true);
  const [mineOnly, setMineOnly] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const heldSet = useMemo(() => new Set(held), [held]);
  const owns = (f: FundRecord) => f.tickers.some((t) => heldSet.has(t));
  const mine = useMemo(() => data.funds.filter(owns), [data.funds, heldSet]); // eslint-disable-line react-hooks/exhaustive-deps

  const pool = useMemo(
    () => data.funds.filter((f) => (category === "all" || f.category === category) && (!hideLeveraged || !f.leveraged)),
    [data.funds, category, hideLeveraged],
  );
  const q = query.trim().toUpperCase();
  const filtered = pool.filter(
    (f) => (!mineOnly || owns(f)) && (!q || f.tickers.some((t) => t.startsWith(q)) || f.name.toUpperCase().includes(q)),
  );
  const asOfYear = Number(data.asOf.slice(0, 4));
  // The tickers of the rows on screen: this year's returns are fetched for those only.
  const [visible, setVisible] = useState<string[]>([]);
  const ytd = useYearToDate(visible);
  const ytdYear = ytd.year ?? asOfYear + 1;
  const years = data.calendarYears;
  const { sorted, sort, toggle } = useSort(
    filtered,
    {
      fund: (f) => f.name,
      fee: (f) => f.fee,
      // Longer records rank ahead of shorter ones, so a lucky single year can't top a decade.
      ann: (f) => (f.r10 !== null ? 200 + f.r10 : f.r5 !== null ? 100 + f.r5 : f.r1),
      ytd: (f) => ytd.returns.get(f.ticker) ?? null,
      ...Object.fromEntries(years.map((y, i) => [`y${y}`, (f: FundRecord) => f.annual[i]])),
      beat: (f) => (f.years >= 5 ? f.beat / f.years : null),
    },
    { key: "ann", dir: "desc" },
  );
  const visibleKey = sorted
    .slice(0, shown)
    .map((f) => f.ticker)
    .join(",");
  useEffect(() => setVisible(visibleKey ? visibleKey.split(",") : []), [visibleKey]);

  const share = (period: Period) => {
    const sp = data.sp500[period];
    const withRecord = pool.filter((f) => f[period] !== null);
    const beat = sp === null ? 0 : withRecord.filter((f) => (f[period] as number) > sp).length;
    return { n: withRecord.length, beat, pctBeat: withRecord.length ? beat / withRecord.length : 0 };
  };
  const ten = share("r10");
  const five = share("r5");
  const steady = pool.filter((f) => f.years >= 10);
  const steadyBeat = steady.filter((f) => f.beat >= 7).length;
  const noun = CATEGORIES.find((c) => c.key === category)!.noun;
  const sp = data.sp500;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => {
              setCategory(c.key);
              setShown(PAGE);
            }}
            className={`rounded-full px-3 py-1.5 text-sm font-medium ${
              category === c.key
                ? "bg-primary-600 text-white"
                : "bg-white text-gray-700 ring-1 ring-gray-200 hover:bg-gray-50"
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat
          label="Beat the S&P 500 over 10 years"
          value={pct(ten.pctBeat, 0)}
          sub={`${ten.beat.toLocaleString()} of ${ten.n.toLocaleString()} ${noun} with a 10-year record`}
        />
        <Stat
          label="Beat it over 5 years"
          value={pct(five.pctBeat, 0)}
          sub={`${five.beat.toLocaleString()} of ${five.n.toLocaleString()}`}
        />
        <Stat
          label="Beat it in 7+ of 10 years"
          value={pct(steady.length ? steadyBeat / steady.length : 0, 0)}
          sub={`${steadyBeat.toLocaleString()} of ${steady.length.toLocaleString()} with ten calendar years`}
        />
      </div>

      <Card
        flush
        title="Every fund's record"
        subtitle={`Return after fees in each calendar year, from each fund's prospectus, with its gap to the S&P 500 that year. ${ytdYear} so far comes from daily prices with payouts reinvested, since funds report a year only once it ends. "Per year" is the average yearly return over the fund's longest period, up to 10 years to ${data.asOf}; its badge is the gap to the S&P 500 over the same years.`}
        action={
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShown(PAGE);
            }}
            placeholder="Search fund or ticker"
            aria-label="Search funds"
            className="w-56 rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/40"
          />
        }
      >
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 pb-3 text-sm text-gray-700 sm:px-6">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={hideLeveraged} onChange={(e) => setHideLeveraged(e.target.checked)} />
            Hide leveraged and inverse funds
          </label>
          {mine.length > 0 && (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} />
              Only funds I own ({mine.length})
            </label>
          )}
          <span className="text-xs text-gray-500">{filtered.length.toLocaleString()} funds</span>
        </div>
        {/* No side padding here: the pinned fund column carries it, so nothing shows beside it when scrolled. */}
        <div className="overflow-x-auto pb-5">
          <table className="min-w-full text-sm">
            <thead className="text-left text-xs font-medium uppercase tracking-wider text-gray-500">
              <tr>
                <SortableTh
                  label="Fund"
                  sortKey="fund"
                  firstDir="asc"
                  sort={sort}
                  onSort={toggle}
                  className="sticky left-0 z-10 pl-5 pr-3 shadow-[1px_0_0_rgb(var(--gray-100))] sm:pl-6 bg-white py-2"
                />
                <SortableTh
                  label="Fee"
                  sortKey="fee"
                  firstDir="asc"
                  sort={sort}
                  onSort={toggle}
                  className="px-3 py-2 text-right"
                />
                <SortableTh
                  label="Per year"
                  sortKey="ann"
                  title="Average yearly return over the fund's longest period, up to 10 years"
                  sort={sort}
                  onSort={toggle}
                  className="px-3 py-2"
                />
                <SortableTh
                  label={`${ytdYear} so far`}
                  sortKey="ytd"
                  title={`From the last close of ${ytdYear - 1}${
                    ytd.through ? ` to ${shortDate(ytd.through)}` : ""
                  }, from daily prices with payouts reinvested. Sorting covers the funds loaded so far.`}
                  sort={sort}
                  onSort={toggle}
                  className="whitespace-nowrap bg-primary-50/50 px-3 py-2 text-right"
                />
                {years.map((y) => (
                  <SortableTh
                    key={y}
                    label={String(y)}
                    sortKey={`y${y}`}
                    sort={sort}
                    onSort={toggle}
                    className="px-3 py-2 text-right"
                  />
                ))}
                <SortableTh
                  label="Years ahead"
                  sortKey="beat"
                  title="Calendar years the fund beat the S&P 500, out of those in its prospectus"
                  sort={sort}
                  onSort={toggle}
                  className="py-2 pl-3 pr-5 sm:pr-6"
                />
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-gray-100 bg-gray-50/80 align-top">
                <td className="sticky left-0 z-10 pl-5 pr-3 shadow-[1px_0_0_rgb(var(--gray-100))] sm:pl-6 bg-gray-50 py-3">
                  <div className="font-semibold text-gray-900">S&amp;P 500</div>
                  <div className="text-xs text-gray-500">The yardstick, dividends included</div>
                </td>
                <td className="px-3 py-3" />
                <td className="px-3 py-3">
                  <div className="num font-semibold text-gray-900">{pct(sp.r10 ?? 0)}</div>
                  <div className="text-[11px] text-gray-500">
                    10 yrs, {asOfYear - 9}–{String(asOfYear).slice(2)}
                  </div>
                </td>
                <td className="bg-primary-50/50 px-3 py-3 text-right">
                  <div className="num font-semibold text-gray-700">{ytd.sp500 === null ? "…" : pct(ytd.sp500)}</div>
                  {ytd.through && (
                    <div className="whitespace-nowrap text-[11px] text-gray-500">to {shortDate(ytd.through)}</div>
                  )}
                </td>
                {years.map((y) => (
                  <td key={y} className="num px-3 py-3 text-right font-semibold text-gray-700">
                    {data.sp500Years[y] === undefined ? "—" : pct(data.sp500Years[y])}
                  </td>
                ))}
                <td className="py-3 pl-3 pr-5 sm:pr-6" />
              </tr>
              {sorted.slice(0, shown).map((f) => (
                <tr key={f.id} className={`border-t border-gray-100 align-top ${owns(f) ? "bg-primary-50/40" : ""}`}>
                  <td
                    className={`sticky left-0 z-10 pl-5 pr-3 shadow-[1px_0_0_rgb(var(--gray-100))] sm:pl-6 py-3 ${owns(f) ? "bg-[color-mix(in_srgb,rgb(var(--bg-primary-50))_50%,rgb(var(--surface)))]" : "bg-white"}`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-gray-900">{f.ticker}</span>
                      {owns(f) && (
                        <span className="rounded-full bg-primary-50 px-2 py-0.5 text-[10px] font-semibold text-primary-700">
                          You own
                        </span>
                      )}
                      {f.leveraged && (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          Leveraged
                        </span>
                      )}
                    </div>
                    <div
                      className="max-w-[11rem] truncate text-xs text-gray-500 sm:max-w-[20rem]"
                      title={f.tickers.join(", ")}
                    >
                      {f.name}
                      {f.tickers.length > 1 &&
                        ` · also ${f.tickers
                          .filter((t) => t !== f.ticker)
                          .slice(0, 3)
                          .join(", ")}`}
                      {f.tickers.length > 4 && "…"}
                    </div>
                  </td>
                  <td className="num px-3 py-3 text-right text-gray-700">{f.fee === null ? "—" : feePct(f.fee)}</td>
                  <td className="px-3 py-3">
                    {(() => {
                      const a = annualized(f, asOfYear);
                      if (!a) return <span className="text-xs text-gray-400">—</span>;
                      return (
                        <>
                          <ReturnCell value={a.value} sp={sp[a.period]} />
                          <div className="whitespace-nowrap text-[11px] text-gray-500">{a.label}</div>
                        </>
                      );
                    })()}
                  </td>
                  <td className="bg-primary-50/50 px-3 py-3 text-right">
                    <YearCell
                      value={ytd.returns.get(f.ticker)}
                      sp={ytd.sp500}
                      empty={ytd.returns.has(f.ticker) ? "—" : "…"}
                    />
                  </td>
                  {years.map((y, i) => (
                    <td key={y} className="px-3 py-3 text-right">
                      <YearCell value={f.annual[i]} sp={data.sp500Years[y]} />
                    </td>
                  ))}
                  <td className="num whitespace-nowrap py-3 pl-3 pr-5 text-gray-700 sm:pr-6">
                    {f.years > 0 ? (
                      <>
                        <span className="font-semibold text-gray-900">{f.beat}</span> of {f.years}
                      </>
                    ) : (
                      <span className="text-xs text-gray-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && <p className="py-8 text-center text-sm text-gray-500">No funds match.</p>}
          {sorted.length > shown && (
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => setShown((n) => n + PAGE * 4)}
                className="rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 shadow-sm hover:bg-gray-50"
              >
                Show more ({(sorted.length - shown).toLocaleString()} left)
              </button>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
