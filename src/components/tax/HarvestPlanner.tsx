"use client";

import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { SortableTh, useSort } from "@/components/ui/SortableHeader";
import {
  estimateHarvest,
  longTermRate,
  ORDINARY_LOSS_LIMIT,
  WASH_DAYS,
  type HarvestCandidate,
  type RealizedThisYear,
} from "@/lib/tax/harvest";
import { formatMoney } from "@/lib/utils/format";

const BRACKETS = [0.1, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37];
const money = (v: number) => formatMoney(v, "USD");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDate = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}`;
const addDays = (iso: string, days: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const keyOf = (c: HarvestCandidate) => `${c.accountId}:${c.ticker}`;

function MoneyInput({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="block text-sm text-gray-700">
      <span className="text-xs font-medium uppercase tracking-wider text-gray-500">{label}</span>
      <input
        type="number"
        step="1"
        value={Math.round(value)}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
        className="num mt-1 w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/40"
      />
    </label>
  );
}

export function HarvestPlanner({
  candidates,
  realized,
  today,
}: {
  candidates: HarvestCandidate[];
  realized: RealizedThisYear;
  today: string;
}) {
  const [bracket, setBracket] = useState(0.22);
  const [gainsShort, setGainsShort] = useState(Math.round(realized.short));
  const [gainsLong, setGainsLong] = useState(Math.round(realized.long));
  // Pre-select every loss without a recent purchase (those risk the wash-sale rule).
  const [picked, setPicked] = useState<Set<string>>(
    () => new Set(candidates.filter((c) => c.recentBuys.length === 0).map(keyOf)),
  );
  const { sorted, sort, toggle } = useSort(candidates, {
    ticker: (c) => c.ticker,
    account: (c) => c.accountName,
    value: (c) => c.value,
    loss: (c) => -c.loss,
    pct: (c) => (c.costBasis !== 0 ? -c.loss / Math.abs(c.costBasis) : null),
    short: (c) => (c.shortTerm === null ? null : -c.shortTerm),
    long: (c) => (c.longTerm === null ? null : -c.longTerm),
  });

  const chosen = candidates.filter((c) => picked.has(keyOf(c)));
  // Unknown holding period counts as short term (it's the same for the $3,000 against income).
  const harvest = {
    short: chosen.reduce((s, c) => s + (c.shortTerm ?? (c.longTerm === null ? c.loss : 0)), 0),
    long: chosen.reduce((s, c) => s + (c.longTerm ?? 0), 0),
  };
  const est = estimateHarvest({ short: gainsShort, long: gainsLong }, harvest, bracket);
  const year = today.slice(0, 4);
  const rebuyAfter = shortDate(addDays(today, WASH_DAYS + 1));
  const toggleOne = (c: HarvestCandidate) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(keyOf(c))) next.delete(keyOf(c));
      else next.add(keyOf(c));
      return next;
    });

  return (
    <div className="space-y-6">
      <Card title="What selling would save" subtitle={`Federal tax for ${year}, estimated. Pick the holdings below.`}>
        <div className="grid gap-5 lg:grid-cols-[18rem_1fr]">
          <div className="space-y-3">
            <label className="block text-sm text-gray-700">
              <span className="text-xs font-medium uppercase tracking-wider text-gray-500">Your tax bracket</span>
              <select
                value={bracket}
                onChange={(e) => setBracket(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/40"
              >
                {BRACKETS.map((b) => (
                  <option key={b} value={b}>
                    {Math.round(b * 100)}% (long-term gains {Math.round(longTermRate(b) * 100)}%)
                  </option>
                ))}
              </select>
            </label>
            <MoneyInput label={`Short-term gains already in ${year}`} value={gainsShort} onChange={setGainsShort} />
            <MoneyInput label={`Long-term gains already in ${year}`} value={gainsLong} onChange={setGainsLong} />
            <p className="text-xs text-gray-500">
              {realized.complete
                ? "Filled in from your sales this year; negative means a loss. Your broker's tax summary is the final word."
                : "Partly filled in: some sales this year couldn't be matched to purchases. Check your broker's tax summary and correct these."}
            </p>
          </div>

          <div className="space-y-3">
            {chosen.length === 0 ? (
              <p className="text-sm text-gray-600">Pick holdings in the table to see the effect.</p>
            ) : (
              <>
                <p className="text-base text-gray-900">
                  Selling {chosen.length === 1 ? chosen[0].ticker : `these ${chosen.length} holdings`} would realize{" "}
                  <span className="font-semibold">{money(est.harvested)}</span> of losses and save about{" "}
                  <span className="font-semibold text-emerald-700">{money(est.saved)}</span> in federal tax for {year}.
                </p>
                <div className="grid gap-3 sm:grid-cols-3">
                  {[
                    ["Cancels gains", est.offsetsGains, `gains you'd otherwise pay tax on this year`],
                    ["Off your income", est.againstIncome, `up to ${money(ORDINARY_LOSS_LIMIT)} a year against salary`],
                    ["Carried forward", est.carriedForward, `to ${Number(year) + 1} and later, no time limit`],
                  ].map(([label, v, sub]) => (
                    <div key={label as string} className="rounded-xl border border-gray-200/80 bg-gray-50/60 p-4">
                      <div className="text-xs font-medium uppercase tracking-wider text-gray-500">{label}</div>
                      <div className="num mt-1 text-xl font-semibold text-gray-900">{money(v as number)}</div>
                      <div className="mt-0.5 text-xs text-gray-500">{sub}</div>
                    </div>
                  ))}
                </div>
              </>
            )}
            <p className="text-xs text-gray-500">
              The carried-forward part saves tax in later years too, against future gains or another{" "}
              {money(ORDINARY_LOSS_LIMIT)} of income each year. Federal only, single filer; state tax and the 3.8%
              investment income tax aren&apos;t included. If you&apos;re married filing separately, the income limit is
              $1,500.
            </p>
          </div>
        </div>
      </Card>

      <Card
        flush
        title="Holdings worth less than you paid"
        subtitle={`In taxable accounts. To use a loss for ${year}, the sale has to happen by December 31.`}
      >
        {candidates.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-gray-600 sm:px-6">
            Nothing in your taxable accounts is below what you paid.
          </p>
        ) : (
          <div className="overflow-x-auto px-5 pb-5 sm:px-6">
            <table className="min-w-full text-sm">
              <thead className="text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                <tr>
                  <th className="w-8 py-2 pr-2" />
                  <SortableTh
                    label="Holding"
                    sortKey="ticker"
                    firstDir="asc"
                    sort={sort}
                    onSort={toggle}
                    className="py-2 pr-3"
                  />
                  <SortableTh
                    label="Value"
                    sortKey="value"
                    sort={sort}
                    onSort={toggle}
                    className="px-3 py-2 text-right"
                  />
                  <SortableTh
                    label="Loss"
                    sortKey="loss"
                    sort={sort}
                    onSort={toggle}
                    className="px-3 py-2 text-right"
                  />
                  <SortableTh
                    label="Short term"
                    sortKey="short"
                    sort={sort}
                    onSort={toggle}
                    className="px-3 py-2 text-right"
                    title="Held a year or less"
                  />
                  <SortableTh
                    label="Long term"
                    sortKey="long"
                    sort={sort}
                    onSort={toggle}
                    className="px-3 py-2 text-right"
                    title="Held more than a year"
                  />
                  <th className="py-2 pl-3">Wash-sale check</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((c) => {
                  const on = picked.has(keyOf(c));
                  return (
                    <tr key={keyOf(c)} className={`border-t border-gray-100 align-top ${on ? "bg-primary-50/30" : ""}`}>
                      <td className="py-3 pr-2">
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={() => toggleOne(c)}
                          aria-label={`Include ${c.ticker}`}
                        />
                      </td>
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-gray-900">
                          {c.kind === "option" ? c.ticker.split(" · ")[0] : c.ticker}
                        </div>
                        <div className="text-xs text-gray-500">
                          {c.accountName} ·{" "}
                          {c.kind === "option"
                            ? `${Math.abs(c.units)} ${c.units < 0 ? "written" : ""} contract${Math.abs(c.units) === 1 ? "" : "s"}, expires ${c.ticker.split(" · ")[1] ?? ""}`.replace(
                                "  ",
                                " ",
                              )
                            : `${Number(c.units.toFixed(4))} shares`}
                        </div>
                      </td>
                      <td className="num px-3 py-3 text-right text-gray-700">
                        {money(Math.abs(c.value))}
                        <div className="text-xs text-gray-400">
                          {c.kind === "option" && c.units < 0
                            ? `cost to close · received ${money(Math.abs(c.costBasis))}`
                            : `paid ${money(c.costBasis)}`}
                        </div>
                      </td>
                      <td className="num px-3 py-3 text-right font-semibold text-rose-700">
                        {money(c.loss)}
                        <div className="text-xs font-normal">
                          {((c.loss / Math.abs(c.costBasis)) * 100).toFixed(0)}%
                        </div>
                      </td>
                      <td className="num px-3 py-3 text-right text-gray-700">
                        {c.shortTerm === null ? (
                          <span className="text-xs text-gray-400">unknown</span>
                        ) : (
                          money(c.shortTerm)
                        )}
                      </td>
                      <td className="num px-3 py-3 text-right text-gray-700">
                        {c.longTerm === null ? (
                          <span className="text-xs text-gray-400">unknown</span>
                        ) : (
                          money(c.longTerm)
                        )}
                      </td>
                      <td className="max-w-[18rem] py-3 pl-3 text-xs">
                        {c.recentBuys.length > 0 ? (
                          <span className="text-amber-800">
                            Bought {c.recentBuys[0].what ? `${c.recentBuys[0].what} ` : ""}
                            {shortDate(c.recentBuys[0].date)} in {c.recentBuys[0].accountName}.{" "}
                            {c.recentBuys[0].sheltered
                              ? "A purchase in a retirement account can cancel the loss for good; check before selling."
                              : c.kind === "option"
                                ? `Closing only the older contracts would defer part of the loss. Closing all of them, and not reopening before ${rebuyAfter}, generally avoids it.`
                                : `Selling only older shares would defer part of the loss. Selling every share, including the new ones, and not buying back before ${rebuyAfter} generally avoids it.`}
                          </span>
                        ) : (
                          <span className="text-gray-600">
                            No buys in the last {WASH_DAYS} days. If you sell today, don&apos;t buy it back in any
                            account before {rebuyAfter}.
                          </span>
                        )}
                        {c.lotsAtGain > 0 && (
                          <div className="mt-1 text-gray-500">
                            {c.lotsAtGain} of its purchases are at a gain; selling everything nets them in.
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
