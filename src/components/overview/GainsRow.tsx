import { StatCard } from "@/components/ui/StatCard";
import { Skeleton } from "@/components/ui/Skeleton";
import { ChartIcon, PercentIcon, SparkIcon } from "@/components/ui/Icons";
import { loadRealized } from "@/lib/returns/loadRealized";
import { describeError } from "@/lib/snaptrade/errors";
import { formatMoney } from "@/lib/utils/format";

const tone = (v: number) => (v >= 0 ? "positive" : "negative");
const signed = (v: number) => `${v > 0 ? "+" : ""}${formatMoney(v, "USD")}`;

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
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
      <StatCard
        label="Realized gain"
        icon={<SparkIcon className="h-4 w-4" />}
        value={signed(r.realized)}
        sub={`${signed(r.realizedThisYear)} in ${r.year}${
          r.optionsRealized !== 0 ? ` · options ${signed(r.optionsRealized)}` : ""
        }`}
        tone={tone(r.realized)}
        href={`${base}#realized`}
        hrefLabel="See gains from sales"
      />
      <StatCard
        label="Dividends received"
        icon={<PercentIcon className="h-4 w-4" />}
        value={formatMoney(r.dividends, "USD")}
        sub={`${formatMoney(r.dividendsThisYear, "USD")} in ${r.year}`}
        href={`${base}#realized`}
        hrefLabel="See dividends by holding"
      />
      <div className="col-span-2 lg:col-span-1">
        <StatCard
          label="Total gain"
          icon={<ChartIcon className="h-4 w-4" />}
          value={signed(total)}
          sub="Unrealized + realized + dividends"
          tone={tone(total)}
          href="/returns"
          hrefLabel="See returns by account and holding"
        />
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
