"use client";

import { useState } from "react";
import { SortableTh, useSort } from "@/components/ui/SortableHeader";
import type { RealizedByTicker } from "@/lib/returns/realized";
import { formatMoney } from "@/lib/utils/format";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDate = (iso: string) =>
  `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}, ${iso.slice(0, 4)}`;
const signed = (v: number) => (Math.abs(v) < 0.005 ? "—" : `${v > 0 ? "+" : ""}${formatMoney(v, "USD")}`);
const toneOf = (v: number) => (Math.abs(v) < 0.005 ? "text-gray-400" : v > 0 ? "text-emerald-700" : "text-rose-700");
const PAGE = 15;

/** Gains from sales and dividends, per holding. */
export function RealizedTable({ rows, year }: { rows: RealizedByTicker[]; year: string }) {
  const [shown, setShown] = useState(PAGE);
  const { sorted, sort, toggle } = useSort(rows, {
    ticker: (r) => r.ticker,
    realized: (r) => r.realized,
    year: (r) => r.realizedThisYear,
    dividends: (r) => r.dividends,
    total: (r) => r.realized + r.dividends,
    last: (r) => r.lastSale,
  });

  if (rows.length === 0) {
    return <p className="px-5 pb-5 text-sm text-gray-600 sm:px-6">No sales or dividends in your history yet.</p>;
  }
  return (
    <div className="overflow-x-auto px-5 pb-5 sm:px-6">
      <table className="min-w-full text-sm">
        <thead className="text-left text-xs font-medium uppercase tracking-wider text-gray-500">
          <tr>
            <SortableTh
              label="Holding"
              sortKey="ticker"
              firstDir="asc"
              sort={sort}
              onSort={toggle}
              className="py-2 pr-3"
            />
            <SortableTh
              label="From sales"
              sortKey="realized"
              sort={sort}
              onSort={toggle}
              className="px-3 py-2 text-right"
            />
            <SortableTh
              label={`Sales in ${year}`}
              sortKey="year"
              sort={sort}
              onSort={toggle}
              className="px-3 py-2 text-right"
            />
            <SortableTh
              label="Dividends"
              sortKey="dividends"
              sort={sort}
              onSort={toggle}
              className="px-3 py-2 text-right"
            />
            <SortableTh label="Total" sortKey="total" sort={sort} onSort={toggle} className="px-3 py-2 text-right" />
            <SortableTh label="Last sale" sortKey="last" sort={sort} onSort={toggle} className="py-2 pl-3 text-right" />
          </tr>
        </thead>
        <tbody>
          {sorted.slice(0, shown).map((r) => (
            <tr key={r.ticker} className="border-t border-gray-100 transition-colors hover:bg-gray-50/70">
              <td className="py-2.5 pr-3 font-semibold text-gray-900">
                {r.ticker}
                {r.unmatched && (
                  <span
                    className="ml-1.5 cursor-help text-xs font-normal text-amber-700"
                    title="Some shares sold have no matching purchase in the history (for example, transferred in), so this is incomplete."
                  >
                    partial
                  </span>
                )}
              </td>
              <td className={`num px-3 py-2.5 text-right ${toneOf(r.realized)}`}>{signed(r.realized)}</td>
              <td className={`num px-3 py-2.5 text-right ${toneOf(r.realizedThisYear)}`}>
                {signed(r.realizedThisYear)}
              </td>
              <td className={`num px-3 py-2.5 text-right ${toneOf(r.dividends)}`}>{signed(r.dividends)}</td>
              <td className={`num px-3 py-2.5 text-right font-semibold ${toneOf(r.realized + r.dividends)}`}>
                {signed(r.realized + r.dividends)}
              </td>
              <td className="num py-2.5 pl-3 text-right text-gray-500">{r.lastSale ? shortDate(r.lastSale) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {sorted.length > shown && (
        <button
          type="button"
          onClick={() => setShown((n) => n + PAGE * 2)}
          className="mt-3 rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm transition hover:bg-gray-50 active:scale-[0.98]"
        >
          Show more ({sorted.length - shown} left)
        </button>
      )}
    </div>
  );
}
