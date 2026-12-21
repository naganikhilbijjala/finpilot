"use client";

import { formatMoney, formatPercent } from "@/lib/utils/format";
import type { AccountReturn } from "@/lib/returns/compute";
import { SortableTh, useSort } from "@/components/ui/SortableHeader";
import { ReturnCell } from "./ReturnCell";

const gainClass = (v: number | null) =>
  v === null ? "text-gray-500" : v >= 0 ? "text-emerald-600" : "text-rose-600";

function Row({ r, bold }: { r: AccountReturn; bold?: boolean }) {
  return (
    <tr className={`border-t border-gray-100 transition-colors hover:bg-gray-50/70 ${bold ? "bg-primary-50/50 font-semibold hover:bg-primary-50/50" : ""}`}>
      <td className="num py-3 pr-3">{r.name}</td>
      <td className="num py-3 px-3 text-right">{formatMoney(r.value, "USD")}</td>
      <td className="num py-3 px-3 text-right">
        {formatMoney(r.contributed - r.withdrawn, "USD")}
      </td>
      <td className={`num py-3 px-3 text-right ${gainClass(r.gain)}`}>
        {formatMoney(r.gain, "USD")}
      </td>
      <td className="num py-3 px-3 text-right">{formatMoney(r.dividends, "USD")}</td>
      <td className="num py-3 px-3 text-right">{formatMoney(r.interest, "USD")}</td>
      <td className={`num py-3 px-3 text-right ${gainClass(r.gain)}`}>
        {r.gain !== null && r.contributed > 0
          ? formatPercent((r.gain / r.contributed) * 100)
          : "—"}
      </td>
      <td className="num py-3 px-3 text-right">
        <ReturnCell value={r.xirr} shortHistory={r.shortHistory} />
      </td>
      <td className="num py-3 pl-3 text-right text-gray-600">{r.since ?? "—"}</td>
    </tr>
  );
}

export function AccountReturns({
  portfolio,
  accounts,
}: {
  portfolio: AccountReturn;
  accounts: AccountReturn[];
}) {
  const { sorted, sort, toggle } = useSort(accounts, {
    name: (r) => r.name,
    value: (r) => r.value,
    deposited: (r) => r.contributed - r.withdrawn,
    gain: (r) => r.gain,
    dividends: (r) => r.dividends,
    interest: (r) => r.interest,
    total: (r) => (r.gain !== null && r.contributed > 0 ? r.gain / r.contributed : null),
    annualized: (r) => r.xirr,
    since: (r) => r.since,
  });
  const th = (label: string, key: string, className: string, title?: string, firstDir?: "asc" | "desc") => (
    <SortableTh label={label} sortKey={key} sort={sort} onSort={toggle} className={className} title={title} firstDir={firstDir} />
  );
  return (
    <div className="overflow-x-auto px-5 pb-5 text-gray-900 sm:px-6">
      <table className="min-w-full text-sm">
        <thead className="text-left text-xs font-medium uppercase tracking-wider text-gray-500">
          <tr>
            {th("Account", "name", "py-2 pr-3", undefined, "asc")}
            {th("Value", "value", "num py-3 px-3 text-right")}
            {th("Net deposited", "deposited", "num py-3 px-3 text-right")}
            {th("Gain", "gain", "num py-3 px-3 text-right")}
            {th("Dividends", "dividends", "num py-3 px-3 text-right", "Paid by stocks and funds, cash or reinvested. Already included in Gain.")}
            {th("Interest", "interest", "num py-3 px-3 text-right", "Earned on money-market sweep funds such as SPAXX. Already included in Gain.")}
            {th("Total return", "total", "num py-3 px-3 text-right", "Gain divided by total deposited; not annualized")}
            {th("Annualized", "annualized", "num py-3 px-3 text-right")}
            {th("Since", "since", "num py-3 pl-3 text-right", undefined, "asc")}
          </tr>
        </thead>
        <tbody>
          <Row r={portfolio} bold />
          {sorted.map((a) => (
            <Row key={a.id} r={a} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
