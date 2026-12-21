"use client";

import { SortableTh, useSort } from "@/components/ui/SortableHeader";
import { PROJECTION_YEARS, type FeeLevel, type FeeRow } from "@/lib/checkup/fees";
import { formatMoney } from "@/lib/utils/format";
import { feePct } from "./feeFormat";

const LEVEL: Record<FeeLevel, { label: string; className: string }> = {
  low: { label: "Low", className: "bg-emerald-50 text-emerald-700" },
  moderate: { label: "Moderate", className: "bg-amber-50 text-amber-800" },
  high: { label: "High", className: "bg-rose-50 text-rose-700" },
};

export function FeeTable({ rows, currency }: { rows: FeeRow[]; currency: string | null }) {
  const { sorted, sort, toggle } = useSort(rows, {
    fund: (r) => r.ticker,
    value: (r) => r.value,
    fee: (r) => r.ratio,
    year: (r) => r.annualCost,
    cost20: (r) => r.cost20,
  });
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead className="text-left text-xs font-medium uppercase tracking-wider text-gray-500">
          <tr>
            <SortableTh label="Fund" sortKey="fund" firstDir="asc" sort={sort} onSort={toggle} className="py-2 pr-3" />
            <SortableTh label="Value" sortKey="value" sort={sort} onSort={toggle} className="px-3 py-2 text-right" />
            <SortableTh label="Fee" sortKey="fee" sort={sort} onSort={toggle} className="px-3 py-2 text-right" />
            <SortableTh label="Per year" sortKey="year" sort={sort} onSort={toggle} className="px-3 py-2 text-right" />
            <SortableTh
              label={`${PROJECTION_YEARS} years`}
              sortKey="cost20"
              sort={sort}
              onSort={toggle}
              className="px-3 py-2 text-right"
            />
            <th className="py-2 pl-3" />
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.ticker} className="border-t border-gray-100">
              <td className="py-2.5 pr-3 font-semibold text-gray-900">{r.ticker}</td>
              <td className="num px-3 py-2.5 text-right text-gray-700">{formatMoney(r.value, currency)}</td>
              <td className="num px-3 py-2.5 text-right text-gray-900">
                {r.ratio === null ? "Not found" : feePct(r.ratio)}
                {r.source === "published" && "*"}
              </td>
              <td className="num px-3 py-2.5 text-right text-gray-700">
                {r.annualCost === null ? "" : formatMoney(r.annualCost, currency)}
              </td>
              <td className="num px-3 py-2.5 text-right text-gray-700">
                {r.cost20 === null ? "" : formatMoney(r.cost20, currency)}
              </td>
              <td className="py-2.5 pl-3">
                {r.level && (
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${LEVEL[r.level].className}`}>
                    {LEVEL[r.level].label}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
