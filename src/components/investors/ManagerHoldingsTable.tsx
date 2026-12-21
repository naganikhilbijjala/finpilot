"use client";

import { TickerLink } from "@/components/screener/TickerLink";
import { SortableTh, useSort } from "@/components/ui/SortableHeader";
import type { Change, ManagerReport } from "@/lib/investors/report";
import { formatCompactMoney } from "@/lib/utils/format";

const CHANGE: Record<Change, { label: string; className: string }> = {
  new: { label: "New", className: "bg-primary-50 text-primary-700" },
  added: { label: "Added", className: "bg-emerald-50 text-emerald-700" },
  reduced: { label: "Trimmed", className: "bg-amber-50 text-amber-800" },
};

/** Change in share count as a number to sort by: new positions first, then biggest adds. */
const changeValue = (h: ManagerReport["holdings"][number]) =>
  h.change === "new" ? 1e9 : h.change ? (h.sharesChangePct ?? 0) : 0;

export function ManagerHoldingsTable({
  holdings,
  owned,
}: {
  holdings: ManagerReport["holdings"];
  owned: Record<string, number>;
}) {
  const hasOwned = Object.keys(owned).length > 0;
  const maxPct = holdings[0]?.pct ?? 1;
  const { sorted, sort, toggle } = useSort(
    holdings.map((h, i) => ({ h, i })),
    {
      rank: (r) => r.i,
      stock: (r) => r.h.ticker ?? r.h.name,
      weight: (r) => r.h.pct,
      value: (r) => r.h.value,
      change: (r) => changeValue(r.h),
      you: (r) => (r.h.ticker ? owned[r.h.ticker] : undefined),
    },
  );
  return (
    <div className="overflow-x-auto px-5 pb-5 sm:px-6">
      <table className="min-w-full text-sm">
        <thead className="text-left text-xs font-medium uppercase tracking-wider text-gray-500">
          <tr>
            <SortableTh label="#" sortKey="rank" firstDir="asc" sort={sort} onSort={toggle} className="w-8 py-2 pr-2" />
            <SortableTh
              label="Stock"
              sortKey="stock"
              firstDir="asc"
              sort={sort}
              onSort={toggle}
              className="py-2 pr-3"
            />
            <SortableTh label="Weight" sortKey="weight" sort={sort} onSort={toggle} className="px-3 py-2 text-right" />
            <SortableTh label="Value" sortKey="value" sort={sort} onSort={toggle} className="px-3 py-2 text-right" />
            <SortableTh label="Last quarter" sortKey="change" sort={sort} onSort={toggle} className="px-3 py-2" />
            {hasOwned && (
              <SortableTh label="You" sortKey="you" sort={sort} onSort={toggle} className="py-2 pl-3 text-right" />
            )}
          </tr>
        </thead>
        <tbody>
          {sorted.map(({ h, i }) => (
            <tr key={h.cusip} className="border-t border-gray-100">
              <td className="num py-3 pr-2 text-xs text-gray-400">{i + 1}</td>
              <td className="py-3 pr-3">
                <div className="font-semibold text-gray-900">
                  {h.ticker ? <TickerLink ticker={h.ticker} /> : h.name}
                </div>
                {h.ticker && <div className="max-w-[16rem] truncate text-xs text-gray-500">{h.name}</div>}
              </td>
              <td className="px-3 py-3">
                <div className="num text-right font-semibold text-gray-900">{h.pct.toFixed(1)}%</div>
                <div className="ml-auto mt-1 h-1.5 w-20 overflow-hidden rounded-full bg-gray-100">
                  <div
                    className="h-full rounded-full bg-primary-500"
                    style={{ width: `${Math.min(100, (h.pct / maxPct) * 100)}%` }}
                  />
                </div>
              </td>
              <td className="num px-3 py-3 text-right text-gray-700">{formatCompactMoney(h.value)}</td>
              <td className="px-3 py-3">
                {h.change ? (
                  <span
                    className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${CHANGE[h.change].className}`}
                  >
                    {CHANGE[h.change].label}
                    {h.change !== "new" &&
                      h.sharesChangePct !== null &&
                      ` ${h.sharesChangePct > 0 ? "+" : ""}${h.sharesChangePct.toFixed(0)}%`}
                  </span>
                ) : (
                  <span className="text-xs text-gray-400">No change</span>
                )}
              </td>
              {hasOwned && (
                <td className="num py-3 pl-3 text-right text-xs">
                  {h.ticker && owned[h.ticker] !== undefined ? (
                    <span className="text-gray-700">{owned[h.ticker].toFixed(2)}%</span>
                  ) : (
                    <span className="text-gray-400">—</span>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
