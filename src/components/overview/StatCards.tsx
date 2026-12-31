import { StatCard } from "@/components/ui/StatCard";
import { ChartIcon, LayersIcon, WalletIcon, SparkIcon } from "@/components/ui/Icons";
import { formatMoney, formatPercent } from "@/lib/utils/format";
import type { Overview } from "@/lib/snaptrade/aggregate";

/**
 * The headline figures. Each card jumps to the section with its details:
 * on the Overview page itself (`base` ""), or to the Overview page from elsewhere.
 */
export function StatCards({
  o,
  valueLabel = "Net worth",
  base = "",
}: {
  o: Overview;
  valueLabel?: string;
  base?: string;
}) {
  const gainTone = o.unrealizedPnl >= 0 ? "positive" : "negative";
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <StatCard
        accent
        label={valueLabel}
        icon={<WalletIcon className="h-4 w-4" />}
        value={formatMoney(o.netWorth, o.currency)}
        sub={`${o.accounts.length} account${o.accounts.length === 1 ? "" : "s"}`}
        href={`${base}#by-account`}
        hrefLabel="See it by account"
      />
      <StatCard
        label="Invested"
        icon={<ChartIcon className="h-4 w-4" />}
        value={formatMoney(o.invested, o.currency)}
        sub={`${o.holdings.length} holding${o.holdings.length === 1 ? "" : "s"}`}
        href={`${base}#holdings`}
        hrefLabel="See your holdings"
      />
      <StatCard
        label="Cash"
        icon={<LayersIcon className="h-4 w-4" />}
        value={formatMoney(o.cash, o.currency)}
        sub={`${o.cashPct.toFixed(1)}% of net worth`}
        href={`${base}#cash`}
        hrefLabel="See cash by account"
      />
      <StatCard
        label="Unrealized gain"
        period="Right now"
        icon={<SparkIcon className="h-4 w-4" />}
        value={formatMoney(o.unrealizedPnl, o.currency)}
        sub={`${formatPercent(o.unrealizedPct)} on cost${
          o.options.length > 0
            ? ` · options ${o.optionsUnrealized >= 0 ? "+" : ""}${formatMoney(o.optionsUnrealized, o.currency)}`
            : ""
        }`}
        tone={gainTone}
        href={`${base}#movers`}
        hrefLabel="See gainers and losers"
      />
    </div>
  );
}
