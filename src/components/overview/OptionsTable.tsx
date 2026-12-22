"use client";

import { SortableTh, useSort } from "@/components/ui/SortableHeader";
import { optionLabel } from "@/lib/options/history";
import type { OptionHolding } from "@/lib/snaptrade/aggregate";
import { formatMoney } from "@/lib/utils/format";

const DAY = 86_400_000;
const money = (v: number | null) => (v === null ? "—" : formatMoney(v, "USD"));
const signed = (v: number | null) => (v === null ? "—" : `${v > 0 ? "+" : ""}${formatMoney(v, "USD")}`);
const toneOf = (v: number | null) =>
  v === null || Math.abs(v) < 0.005 ? "text-gray-500" : v > 0 ? "text-emerald-700" : "text-rose-700";

function daysLeft(expiration: string): number {
  const today = new Date();
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((Date.parse(`${expiration}T00:00:00Z`) - start) / DAY);
}

/** Open option contracts: what they're worth now against what was paid (or received, if written). */
export function OptionsTable({ options }: { options: OptionHolding[] }) {
  const { sorted, sort, toggle } = useSort(options, {
    contract: (o) => `${o.underlying} ${o.expiration}`,
    position: (o) => o.contracts,
    value: (o) => o.marketValue,
    gain: (o) => o.unrealizedPnl,
    expires: (o) => o.expiration,
  });

  return (
    <div className="overflow-x-auto px-5 pb-5 sm:px-6">
      <table className="min-w-full text-sm">
        <thead className="text-left text-xs font-medium uppercase tracking-wider text-gray-500">
          <tr>
            <SortableTh
              label="Contract"
              sortKey="contract"
              firstDir="asc"
              sort={sort}
              onSort={toggle}
              className="py-2 pr-3"
            />
            <SortableTh
              label="Position"
              sortKey="position"
              sort={sort}
              onSort={toggle}
              className="px-3 py-2 text-right"
            />
            <SortableTh
              label="Value"
              title="What closing it would bring in (or cost, for a written option)"
              sortKey="value"
              sort={sort}
              onSort={toggle}
              className="px-3 py-2 text-right"
            />
            <SortableTh label="Gain" sortKey="gain" sort={sort} onSort={toggle} className="px-3 py-2 text-right" />
            <SortableTh
              label="Expires"
              sortKey="expires"
              firstDir="asc"
              sort={sort}
              onSort={toggle}
              className="py-2 pl-3 text-right"
            />
          </tr>
        </thead>
        <tbody>
          {sorted.map((o) => {
            const left = daysLeft(o.expiration);
            const short = o.contracts < 0;
            const n = Math.abs(o.contracts);
            const pct =
              o.unrealizedPnl !== null && o.costBasis ? (o.unrealizedPnl / Math.abs(o.costBasis)) * 100 : null;
            return (
              <tr
                key={`${o.accountId}:${o.symbol}`}
                className="border-t border-gray-100 align-top transition-colors hover:bg-gray-50/70"
              >
                <td className="py-2.5 pr-3">
                  <div className="font-semibold text-gray-900">{optionLabel(o).split(" · ")[0]}</div>
                  <div className="text-xs text-gray-500">{o.accountName}</div>
                </td>
                <td className="px-3 py-2.5 text-right">
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-xs font-medium ${
                      short ? "bg-amber-50 text-amber-800" : "bg-sky-50 text-sky-800"
                    }`}
                  >
                    {short ? "Written" : "Bought"}
                  </span>
                  <div className="num mt-1 text-xs text-gray-500">
                    {n} contract{n === 1 ? "" : "s"}
                    {o.multiplier !== 100 ? ` × ${o.multiplier}` : ""}
                  </div>
                </td>
                <td className="num px-3 py-2.5 text-right text-gray-800">
                  {money(o.marketValue === null ? null : Math.abs(o.marketValue))}
                  <div className="text-xs text-gray-400">
                    {o.costBasis === null ? "" : `${short ? "received" : "paid"} ${money(Math.abs(o.costBasis))}`}
                  </div>
                </td>
                <td className={`num px-3 py-2.5 text-right font-semibold ${toneOf(o.unrealizedPnl)}`}>
                  {signed(o.unrealizedPnl)}
                  {pct !== null && <div className="text-xs font-normal">{pct.toFixed(0)}%</div>}
                </td>
                <td className="num py-2.5 pl-3 text-right">
                  <div className="text-gray-800">{optionLabel(o).split(" · ")[1]}</div>
                  <div
                    className={`text-xs ${left < 0 ? "text-gray-400" : left <= 7 ? "font-semibold text-rose-700" : "text-gray-500"}`}
                  >
                    {left < 0 ? "expired" : left === 0 ? "today" : `${left} day${left === 1 ? "" : "s"} left`}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
