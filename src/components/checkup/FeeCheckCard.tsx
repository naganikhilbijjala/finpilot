import { Suspense } from "react";
import { Card } from "@/components/ui/Card";
import { FeeAlternatives } from "./FeeAlternatives";
import { SUGGEST_FROM_RATIO } from "@/lib/checkup/alternatives";
import { Notice } from "@/components/ui/Notice";
import {
  ASSUMED_GROWTH,
  feeCheck,
  LOW_COST_RATIO,
  PROJECTION_YEARS,
  type FeeLevel,
  type FundFeeInput,
} from "@/lib/checkup/fees";
import { expenseRatioFor, type FundFee } from "@/lib/checkup/loadFees";
import type { LoadedExposure } from "@/lib/exposure/load";
import { formatMoney } from "@/lib/utils/format";

/** First lookups read SEC reports; stop waiting well before the request limit. */
const LOOKUP_BUDGET_MS = 25_000;
const PENDING = Symbol("pending");
const FAILED = Symbol("failed");

/** Fees are small numbers: 0.03%, 0.75%. */
const feePct = (ratio: number) =>
  ratio >= 0.001 ? `${(ratio * 100).toFixed(2)}%` : `${(ratio * 100).toFixed(4).replace(/(\.\d\d\d*?)0+$/, "$1")}%`;

const LEVEL: Record<FeeLevel, { label: string; className: string }> = {
  low: { label: "Low", className: "bg-emerald-50 text-emerald-700" },
  moderate: { label: "Moderate", className: "bg-amber-50 text-amber-800" },
  high: { label: "High", className: "bg-rose-50 text-rose-700" },
};

/** What your funds charge each year, and what that compounds to. */
export async function FeeCheckCard({ exposure }: { exposure: Promise<LoadedExposure> }) {
  let data;
  try {
    data = await exposure;
  } catch (err) {
    console.error("Fee check failed:", err instanceof Error ? err.message : err);
    return <Notice tone="warning">The fee check isn&apos;t available right now. Reload in a minute.</Notice>;
  }
  const currency = data.currency;
  const funds = data.exposure.funds.filter((f) => f.value > 0);

  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<typeof PENDING>((resolve) => {
    timer = setTimeout(() => resolve(PENDING), LOOKUP_BUDGET_MS);
  });
  const looked = await Promise.all(
    funds.map(async (f) => {
      const fee: FundFee | null | typeof PENDING | typeof FAILED = await Promise.race([
        expenseRatioFor(f.ticker).catch((err): typeof FAILED => {
          console.error(`Expense ratio lookup failed for ${f.ticker}:`, err instanceof Error ? err.message : err);
          return FAILED;
        }),
        deadline,
      ]);
      return { ticker: f.ticker, value: f.value, fee };
    }),
  );
  clearTimeout(timer);
  const pending = looked.filter((l) => l.fee === PENDING).map((l) => l.ticker);
  const failed = looked.filter((l) => l.fee === FAILED).map((l) => l.ticker);
  const inputs: FundFeeInput[] = looked
    .filter((l) => l.fee !== PENDING && l.fee !== FAILED)
    .map((l) => {
      const fee = l.fee as FundFee | null;
      return {
        ticker: l.ticker,
        value: l.value,
        ratio: fee?.ratio ?? null,
        periodEnd: fee?.periodEnd ?? null,
        source: fee?.source,
      };
    });
  const check = feeCheck(inputs, data.exposure.total);
  const costly = check.rows
    .filter((r) => r.ratio !== null && r.ratio >= SUGGEST_FROM_RATIO)
    .map((r) => ({ ticker: r.ticker, value: r.value, ratio: r.ratio as number }));
  const published = check.rows.filter((r) => r.source === "published").map((r) => r.ticker);

  return (
    <Card
      title="What your funds cost"
      subtitle="Expense ratios from each fund's latest report to the SEC. Individual stocks charge no fund fee."
    >
      {funds.length === 0 ? (
        <p className="text-sm text-gray-600">
          You don&apos;t hold any ETFs or mutual funds, so there are no fund fees.
        </p>
      ) : (
        <div className="space-y-5">
          {check.knownValue > 0 && (
            <p className="text-base text-gray-900">
              Your funds cost <span className="font-semibold">{formatMoney(check.annualCost, currency)} a year</span>
              {check.fundRatio !== null && <> ({feePct(check.fundRatio)} of the money in them)</>}. Over{" "}
              {PROJECTION_YEARS} years, growing {Math.round(ASSUMED_GROWTH * 100)}% a year, that adds up to about{" "}
              <span className="font-semibold">{formatMoney(check.cost20, currency)}</span>, because money paid in fees
              never gets to grow.
              {check.saving20 >= 500 && (
                <>
                  {" "}
                  In funds charging {feePct(LOW_COST_RATIO)}, like many broad index funds, you&apos;d keep about{" "}
                  <span className="font-semibold text-emerald-700">{formatMoney(check.saving20, currency)}</span> more.
                </>
              )}
            </p>
          )}

          {check.rows.length > 0 && (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                  <tr>
                    <th className="py-2 pr-3">Fund</th>
                    <th className="px-3 py-2 text-right">Value</th>
                    <th className="px-3 py-2 text-right">Fee</th>
                    <th className="px-3 py-2 text-right">Per year</th>
                    <th className="px-3 py-2 text-right">{PROJECTION_YEARS} years</th>
                    <th className="py-2 pl-3" />
                  </tr>
                </thead>
                <tbody>
                  {check.rows.map((r) => (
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
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${LEVEL[r.level].className}`}
                          >
                            {LEVEL[r.level].label}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {costly.length > 0 && (
            <Suspense
              fallback={<p className="text-sm text-gray-500">Looking for cheaper funds that hold much the same…</p>}
            >
              <FeeAlternatives funds={costly} currency={currency} />
            </Suspense>
          )}

          <div className="space-y-1.5 text-xs text-gray-500">
            {pending.length > 0 && <p>Still looking up {pending.join(", ")} in SEC reports; reload in a minute.</p>}
            {published.length > 0 && (
              <p>
                * {published.join(", ")}: the fund&apos;s published fee, since it doesn&apos;t file the SEC report the
                others come from.
              </p>
            )}
            {failed.length > 0 && (
              <p>Couldn&apos;t reach the SEC for {failed.join(", ")} just now; reload in a minute.</p>
            )}
            {check.unknown.length > 0 && (
              <p>No fee in SEC fund reports for {check.unknown.join(", ")}; check the fund&apos;s website.</p>
            )}
            <p>
              Before switching, make sure a cheaper fund holds the same things. Selling in a taxable account can trigger
              capital gains tax, so directing new money to the cheaper fund is often the better move.
            </p>
          </div>
        </div>
      )}
    </Card>
  );
}
