import { pct, shortDate, signedPct } from "@/components/investors/format";
import { Card } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { tradingCheck, type TradingWindow } from "@/lib/checkup/trading";
import { benchmarkIndex, type LoadedHistory } from "@/lib/returns/loadPerformance";
import { combineSeries } from "@/lib/returns/series";
import { formatMoney } from "@/lib/utils/format";

/** Below this per-year gap, trading neither clearly helped nor hurt. */
const NEUTRAL = 0.005;
/** Within this share of your balance, you and the index are about even. */
const EVEN = 0.005;

const periodOf = (w: TradingWindow) => (w.years === 1 ? "the last year" : `the last ${w.years} years`);

function IndexVerdict({ w }: { w: TradingWindow }) {
  const { actualValue, indexValue } = w.index;
  const gap = actualValue - indexValue;
  if (Math.abs(gap) <= EVEN * Math.max(actualValue, indexValue)) {
    return (
      <p className="text-base text-gray-900">
        Over {periodOf(w)}, you did <span className="font-semibold">about the same</span> as putting the same money in
        an S&amp;P 500 fund.
      </p>
    );
  }
  const ahead = gap > 0;
  return (
    <p className="text-base text-gray-900">
      Over {periodOf(w)}, you&apos;re{" "}
      <span className={`font-semibold ${ahead ? "text-emerald-700" : "text-rose-700"}`}>
        {formatMoney(Math.abs(gap), "USD")} {ahead ? "ahead of" : "behind"}
      </span>{" "}
      where the same money would be in an S&amp;P 500 fund.
    </p>
  );
}

/** Only shown when you sold something from a mostly invested start. */
function SellingVerdict({ w }: { w: TradingWindow }) {
  const sells = `${w.sells} ${w.sells === 1 ? "sale" : "sales"}`;
  if (Math.abs(w.edgePerYear) < NEUTRAL) {
    return (
      <p className="text-sm text-gray-700">
        <span className="font-medium">Selling:</span> compared with keeping what you held at the start, your {sells} and
        other changes made little difference ({signedPct(w.edgePerYear)}/yr).
      </p>
    );
  }
  const helped = w.edgePerYear > 0;
  return (
    <p className="text-sm text-gray-700">
      <span className="font-medium">Selling:</span> compared with keeping what you held at the start (
      {signedPct(w.untouched)}), your {sells} and other changes{" "}
      <span className={`font-medium ${helped ? "text-emerald-700" : "text-rose-700"}`}>
        {helped ? "added" : "cost you"} {pct(Math.abs(w.edgePerYear))} a year
      </span>
      .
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

/** "How did my picks do?": your money against the same money in the S&P 500, plus a selling check when it applies. */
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
      <Card title="How did my picks do?">
        <p className="text-sm text-gray-600">No transaction history to check yet.</p>
      </Card>
    );
  }

  const all = combineSeries("all", "All", data.series);
  const check = tradingCheck({
    dates: data.dates,
    t: all.t,
    v: all.v,
    cf: all.cf,
    firstIdx: all.firstIdx,
    bench: benchmarkIndex(data.dates, spy),
    accounts: data.inputs,
    histories: data.histories,
  });

  const judged = check.windows.some((w) => w.judgesTrading);
  return (
    <Card
      title="How did my picks do?"
      subtitle="What you have now, against putting the same money into an S&P 500 fund: your starting balance and every deposit and withdrawal, on the same days."
    >
      {check.windows.length === 0 ? (
        <p className="text-sm text-gray-600">This needs at least a year of history in these accounts.</p>
      ) : (
        <div className="space-y-6">
          {check.windows.map((w) => (
            <div key={w.years} className="space-y-3 border-b border-gray-100 pb-5 last:border-0 last:pb-0">
              <IndexVerdict w={w} />
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Stat
                  label="You have"
                  value={formatMoney(w.index.actualValue, "USD")}
                  hint={`since ${shortDate(w.from)}`}
                />
                <Stat label="Same money in S&P 500" value={formatMoney(w.index.indexValue, "USD")} />
                <Stat
                  label="Money in"
                  value={formatMoney(w.index.startValue + w.index.netDeposits, "USD")}
                  hint={`${formatMoney(w.index.startValue, "USD")} at the start + ${formatMoney(w.index.netDeposits, "USD")} added`}
                />
                <Stat label="Your return" value={signedPct(w.actual)} hint={`S&P 500 ${signedPct(w.bench)}`} />
              </div>
              {w.judgesTrading && <SellingVerdict w={w} />}
            </div>
          ))}
          <p className="text-xs text-gray-500">
            Dividends are reinvested on both sides. &quot;Your return&quot; is time-weighted, so deposits don&apos;t
            count as gains. Option trades are left out.
            {judged &&
              check.unpriced.length > 0 &&
              ` No price history for ${check.unpriced.join(", ")}, so they're left out of "what you held at the start".`}
          </p>
        </div>
      )}
    </Card>
  );
}
