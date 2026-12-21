import { pct, shortDate, signedPct } from "@/components/investors/format";
import { Card } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { tradingCheck, type TradingWindow } from "@/lib/checkup/trading";
import { benchmarkIndex, type LoadedHistory } from "@/lib/returns/loadPerformance";
import { combineSeries } from "@/lib/returns/series";
import { formatMoney } from "@/lib/utils/format";

/** Below this per-year gap, trading neither clearly helped nor hurt. */
const NEUTRAL = 0.005;

function Verdict({ w }: { w: TradingWindow }) {
  const period = w.years === 1 ? "the last year" : `the last ${w.years} years`;
  if (w.trades === 0) return <p className="text-base text-gray-900">You made no trades over {period}: nothing to compare.</p>;
  if (Math.abs(w.edgePerYear) < NEUTRAL) {
    return (
      <p className="text-base text-gray-900">
        Over {period}, your {w.trades} trades <span className="font-semibold">made little difference</span> (
        {signedPct(w.edgePerYear)}/yr).
      </p>
    );
  }
  const helped = w.edgePerYear > 0;
  return (
    <p className="text-base text-gray-900">
      Over {period}, your trades{" "}
      <span className={`font-semibold ${helped ? "text-emerald-700" : "text-rose-700"}`}>
        {helped ? "added" : "cost you"} {pct(Math.abs(w.edgePerYear))} a year
      </span>
      , roughly {formatMoney(Math.abs(w.dollars), "USD")} {helped ? "gained" : "lost"} compared with leaving the portfolio alone.
    </p>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div>
      <div className="text-xs font-medium uppercase tracking-wider text-gray-500">{label}</div>
      <div className="num mt-1 text-lg font-semibold text-gray-900">{value}</div>
      {hint && <div className="text-xs text-gray-500">{hint}</div>}
    </div>
  );
}

/** "Did my trading help?": actual return vs the start-of-period portfolio left untouched. */
export async function TradingCheckCard({ history }: { history: Promise<LoadedHistory> }) {
  let data;
  try {
    data = await history;
  } catch (err) {
    console.error("Trading check failed:", err instanceof Error ? err.message : err);
    return <Notice tone="warning">The trading check isn&apos;t available right now. Reload in a minute.</Notice>;
  }
  const spy = data.histories.get("SPY");
  if (data.dates.length === 0 || data.series.length === 0 || !spy) {
    return (
      <Card title="Did my trading help?">
        <p className="text-sm text-gray-600">No transaction history to check yet.</p>
      </Card>
    );
  }

  const all = combineSeries("all", "All", data.series);
  const check = tradingCheck({
    dates: data.dates,
    t: all.t,
    firstIdx: all.firstIdx,
    bench: benchmarkIndex(data.dates, spy),
    accounts: data.inputs,
    histories: data.histories,
  });

  return (
    <Card
      title="Did my trading help?"
      subtitle="Your actual return against the exact portfolio you held at the start, left alone: same shares, same cash, dividends reinvested. The gap is what all your buying and selling since then added or cost."
    >
      {check.windows.length === 0 ? (
        <p className="text-sm text-gray-600">This needs at least a year of history in these accounts.</p>
      ) : (
        <div className="space-y-6">
          {check.windows.map((w) => (
            <div key={w.years} className="space-y-3 border-b border-gray-100 pb-5 last:border-0 last:pb-0">
              <Verdict w={w} />
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Stat label="Your return" value={signedPct(w.actual)} hint={`since ${shortDate(w.from)}`} />
                <Stat label="If left alone" value={signedPct(w.untouched)} hint={`${formatMoney(w.startValue, "USD")} at the start`} />
                <Stat label="S&P 500" value={signedPct(w.bench)} hint="for context" />
                <Stat label="Trades" value={String(w.trades)} hint={`${formatMoney(w.traded, "USD")} bought and sold`} />
              </div>
            </div>
          ))}
          <p className="text-xs text-gray-500">
            Time-weighted, so deposits and withdrawals don&apos;t count as gains or losses, but new money left sitting in
            cash does count against your trades. Option trades are left out.
            {check.unpriced.length > 0 && ` No price history for ${check.unpriced.join(", ")}, so they're left out of "if left alone".`}
          </p>
        </div>
      )}
    </Card>
  );
}
