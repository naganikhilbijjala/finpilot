import { after } from "next/server";
import { compoundedCost, PROJECTION_YEARS } from "@/lib/checkup/fees";
import type { Alternative } from "@/lib/checkup/alternatives";
import { alternativesFor } from "@/lib/checkup/loadAlternatives";
import { formatMoney } from "@/lib/utils/format";

/** Comparing holdings reads many SEC filings the first time; stop waiting before the request limit. */
const BUDGET_MS = 25_000;
const PENDING = Symbol("pending");

const feePct = (ratio: number) =>
  ratio >= 0.001 ? `${(ratio * 100).toFixed(2)}%` : `${(ratio * 100).toFixed(4).replace(/(\.\d\d\d*?)0+$/, "$1")}%`;

export interface CostlyFund {
  ticker: string;
  value: number;
  ratio: number;
}

/** Cheaper funds holding much the same as each costly fund. */
export async function FeeAlternatives({ funds, currency }: { funds: CostlyFund[]; currency: string | null }) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<typeof PENDING>((resolve) => {
    timer = setTimeout(() => resolve(PENDING), BUDGET_MS);
  });
  const found = await Promise.all(
    funds.map(async (f) => {
      const alts: Alternative[] | typeof PENDING = await Promise.race([
        alternativesFor(f.ticker, f.ratio).catch((err): Alternative[] => {
          console.error(`Alternatives lookup failed for ${f.ticker}:`, err instanceof Error ? err.message : err);
          return [];
        }),
        deadline,
      ]);
      return { fund: f, alts };
    }),
  );
  clearTimeout(timer);

  const pending = found.filter((x) => x.alts === PENDING).map((x) => x.fund.ticker);
  const done = found.filter((x): x is { fund: CostlyFund; alts: Alternative[] } => x.alts !== PENDING);
  const withAlts = done.filter((x) => x.alts.length > 0);
  const without = done.filter((x) => x.alts.length === 0).map((x) => x.fund.ticker);

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-gray-900">Cheaper funds that hold much the same</h3>
      {withAlts.map(({ fund, alts }) => (
        <div key={fund.ticker} className="rounded-lg border border-gray-200 px-4 py-3">
          <p className="text-sm text-gray-900">
            <span className="font-semibold">{fund.ticker}</span> charges {feePct(fund.ratio)}.
          </p>
          <ul className="mt-2 space-y-1.5">
            {alts.map((a) => {
              const saved = compoundedCost(fund.value, fund.ratio) - compoundedCost(fund.value, a.ratio);
              return (
                <li key={a.ticker} className="text-sm text-gray-700">
                  <span className="font-semibold text-gray-900">{a.ticker}</span> charges {feePct(a.ratio)}
                  {a.overlap === null
                    ? ", holding the same asset"
                    : `, and ${Math.round(a.overlap)}% of its money is in the same companies`}
                  . On your {formatMoney(fund.value, currency)}, that&apos;s about{" "}
                  <span className="font-semibold text-emerald-700">{formatMoney(saved, currency)}</span> more kept over{" "}
                  {PROJECTION_YEARS} years.
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <div className="space-y-1 text-xs text-gray-500">
        {without.length > 0 && (
          <p>No cheaper index fund we compare against holds much the same as {without.join(", ")}.</p>
        )}
        {pending.length > 0 && <p>Still comparing {pending.join(", ")} with cheaper funds; reload in a minute.</p>}
        {withAlts.some((x) => x.alts.some((a) => a.overlap !== null)) && (
          <p>
            &quot;Same companies&quot; compares each fund&apos;s latest holdings report. An index fund simply follows
            its market; an actively managed fund is trying to beat it, which is what its higher fee pays for.
          </p>
        )}
      </div>
    </div>
  );
}
