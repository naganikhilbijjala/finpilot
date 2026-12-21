"use client";

import { useEffect, useMemo, useState } from "react";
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

function ReturnCell({ value, sp }: { value: number | null; sp: number | null }) {
  if (value === null) return <span className="text-xs text-gray-400">too new</span>;
  const gap = sp === null ? null : value - sp;
  return (
    <div>
      <div className="num font-semibold text-gray-900">{pct(value)}</div>
      {gap !== null && Math.abs(gap) < 0.0005 && (
        <span className="inline-block rounded-full bg-gray-100 px-1.5 py-0.5 text-[11px] font-semibold text-gray-600">
          ≈ S&amp;P
        </span>
      )}
      {gap !== null && Math.abs(gap) >= 0.0005 && (
        <span
          className={`num inline-block rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
            gap >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
          }`}
        >
          {signedPct(gap)}
        </span>
      )}
    </div>
  );
}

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
  const { sorted, sort, toggle } = useSort(
    filtered,
    {
      fund: (f) => f.name,
      fee: (f) => f.fee,
      r1: (f) => f.r1,
      r5: (f) => f.r5,
      r10: (f) => f.r10,
      beat: (f) => (f.years >= 5 ? f.beat / f.years : null),
    },
    { key: "r10", dir: "desc" },
  );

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
        subtitle={`Average yearly return after fees to ${data.asOf}, from each fund's prospectus. Badges show the gap to the S&P 500 (${pct(
          sp.r1 ?? 0,
        )} over 1 year, ${pct(sp.r5 ?? 0)}/yr over 5, ${pct(sp.r10 ?? 0)}/yr over 10).`}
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
        <div className="overflow-x-auto px-5 pb-5 sm:px-6">
          <table className="min-w-full text-sm">
            <thead className="text-left text-xs font-medium uppercase tracking-wider text-gray-500">
              <tr>
                <SortableTh
                  label="Fund"
                  sortKey="fund"
                  firstDir="asc"
                  sort={sort}
                  onSort={toggle}
                  className="py-2 pr-3"
                />
                <SortableTh
                  label="Fee"
                  sortKey="fee"
                  firstDir="asc"
                  sort={sort}
                  onSort={toggle}
                  className="px-3 py-2 text-right"
                />
                <SortableTh label="1 year" sortKey="r1" sort={sort} onSort={toggle} className="px-3 py-2" />
                <SortableTh label="5 years" sortKey="r5" sort={sort} onSort={toggle} className="px-3 py-2" />
                <SortableTh label="10 years" sortKey="r10" sort={sort} onSort={toggle} className="px-3 py-2" />
                <SortableTh
                  label="Years ahead"
                  sortKey="beat"
                  title="Calendar years the fund beat the S&P 500, out of those in its prospectus"
                  sort={sort}
                  onSort={toggle}
                  className="py-2 pl-3"
                />
              </tr>
            </thead>
            <tbody>
              {sorted.slice(0, shown).map((f) => (
                <tr key={f.id} className={`border-t border-gray-100 align-top ${owns(f) ? "bg-primary-50/40" : ""}`}>
                  <td className="py-3 pr-3">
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
                    <div className="max-w-[20rem] truncate text-xs text-gray-500" title={f.tickers.join(", ")}>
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
                    <ReturnCell value={f.r1} sp={sp.r1} />
                  </td>
                  <td className="px-3 py-3">
                    <ReturnCell value={f.r5} sp={sp.r5} />
                  </td>
                  <td className="px-3 py-3">
                    <ReturnCell value={f.r10} sp={sp.r10} />
                  </td>
                  <td className="num py-3 pl-3 text-gray-700">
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
