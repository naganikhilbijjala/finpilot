import { StatCard } from "@/components/ui/StatCard";
import { Skeleton } from "@/components/ui/Skeleton";
import { ChartIcon, PercentIcon, SparkIcon } from "@/components/ui/Icons";
import { loadRealized } from "@/lib/returns/loadRealized";
import { describeError } from "@/lib/snaptrade/errors";
import { formatMoney } from "@/lib/utils/format";

const tone = (v: number) => (v >= 0 ? "positive" : "negative");
const signed = (v: number) => `${v > 0 ? "+" : ""}${formatMoney(v, "USD")}`;
const shortDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const list = (items: string[]) =>
  items.length <= 2 ? items.join(" and ") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

/**
 * Holdings that disappeared without a sale in the history. Brokerages update
 * holdings within minutes but report the sale itself about a day later; until
 * then the loss or gain has left Unrealized without reaching Realized.
 */
export function UnreportedSales({
  items,
  through,
}: {
  items: { ticker: string; cost: number }[];
  through: string | null;
}) {
  const tickers = [...new Set(items.map((i) => i.ticker))];
  const shown = tickers.length > 6 ? [...tickers.slice(0, 6), `${tickers.length - 6} more`] : tickers;
  const cost = items.reduce((s, i) => s + i.cost, 0);
  return (
    <div role="note" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <p className="font-semibold">Waiting on your brokerage to report the sale of {list(shown)}</p>
      <p className="mt-1">
        {tickers.length === 1 ? "It's" : "They're"} no longer in your account, but the sale isn&apos;t in your
        transaction history yet{through ? ` (it runs through ${shortDate(through)})` : ""}. Until it arrives, usually
        within a day, the gain or loss on the {formatMoney(cost, "USD")} you paid for{" "}
        {tickers.length === 1 ? "it" : "them"} is in neither Realized gain nor Total gain. If it&apos;s been more than a
        few days, the shares were probably moved to another account or renamed instead.
      </p>
    </div>
  );
}

/**
 * Realized gains, dividends and the total gain (with the unrealized gain
 * passed in). Reads the whole transaction history, so it streams in after
 * the headline cards.
 */
export async function GainsRow({
  viewKey,
  unrealized,
  base = "",
}: {
  viewKey: string;
  unrealized: number;
  base?: string;
}) {
  let r;
  try {
    r = await loadRealized(viewKey);
  } catch (err) {
    return (
      <p className="rounded-2xl border border-gray-200/80 bg-white p-4 text-sm text-gray-500 shadow-card">
        Couldn&apos;t load realized gains: {describeError(err)}.
      </p>
    );
  }
  const total = unrealized + r.realized + r.dividends;
  const pending = r.unreported.length > 0;
  return (
    <div className="space-y-4">
      {pending && <UnreportedSales items={r.unreported} through={r.through} />}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard
          label="Realized gain"
          period="All time"
          icon={<SparkIcon className="h-4 w-4" />}
          value={signed(r.realized)}
          sub={`${r.optionsRealized !== 0 ? `Includes options ${signed(r.optionsRealized)} · ` : ""}This year (${
            r.year
          }): ${signed(r.realizedThisYear)}`}
          tone={tone(r.realized)}
          subTone="neutral"
          href={`${base}#realized`}
          hrefLabel="See gains from sales"
        />
        <StatCard
          label="Dividends received"
          period="All time"
          icon={<PercentIcon className="h-4 w-4" />}
          value={formatMoney(r.dividends, "USD")}
          sub={`This year (${r.year}): ${formatMoney(r.dividendsThisYear, "USD")}`}
          href={`${base}#realized`}
          hrefLabel="See dividends by holding"
        />
        <div className="col-span-2 lg:col-span-1">
          <StatCard
            label="Total gain"
            period="All time"
            icon={<ChartIcon className="h-4 w-4" />}
            value={signed(total)}
            sub={
              pending
                ? "Unrealized + realized + dividends · missing unreported sales"
                : "Unrealized + realized + dividends"
            }
            tone={tone(total)}
            href="/returns"
            hrefLabel="See returns by account and holding"
          />
        </div>
      </div>
    </div>
  );
}

export function GainsRowSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-3" aria-busy="true">
      {Array.from({ length: 3 }).map((_, i) => (
        <div
          key={i}
          className={`rounded-2xl border border-gray-200/80 bg-white p-5 shadow-card ${i === 2 ? "col-span-2 lg:col-span-1" : ""}`}
        >
          <Skeleton className="h-3 w-24" />
          <Skeleton className="mt-3 h-7 w-32" />
          <Skeleton className="mt-3 h-3 w-28" />
        </div>
      ))}
    </div>
  );
}
