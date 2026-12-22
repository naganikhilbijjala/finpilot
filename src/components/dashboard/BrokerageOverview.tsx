import Link from "next/link";
import { Suspense } from "react";
import { AccountDonut } from "@/components/overview/AccountDonut";
import { GainsRow, GainsRowSkeleton } from "@/components/overview/GainsRow";
import { Movers } from "@/components/overview/Movers";
import { StatCards } from "@/components/overview/StatCards";
import { Card } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { buildOverview } from "@/lib/snaptrade/aggregate";
import { describeError } from "@/lib/snaptrade/errors";
import { filterSnapshot } from "@/lib/groups/groups";
import { resolvePageView } from "@/lib/groups/views";
import { fetchSnapshot } from "@/lib/snaptrade/snapshot";

function DetailsLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="rounded-lg px-2 py-1 text-sm font-medium text-primary-600 transition hover:bg-primary-50 hover:text-primary-700 active:scale-95"
    >
      Details →
    </Link>
  );
}

/** Net worth, allocation and movers for your own money (managed accounts excluded). */
export async function BrokerageOverview() {
  let overview;
  let viewKey = "mine";
  try {
    const { include, view } = await resolvePageView("mine", "mine");
    viewKey = view.key;
    overview = buildOverview(filterSnapshot(await fetchSnapshot(), include));
  } catch (err) {
    console.error("SnapTrade snapshot failed:", describeError(err));
    return <Notice tone="error">Could not fetch accounts from SnapTrade. {describeError(err)}.</Notice>;
  }

  return (
    <div className="space-y-6">
      <div>
        <SectionHeading title="Your money" href="/overview" linkLabel="Full overview" />
        <div className="space-y-4">
          <StatCards o={overview} base="/overview" />
          <Suspense fallback={<GainsRowSkeleton />}>
            <GainsRow viewKey={viewKey} unrealized={overview.unrealizedPnl} base="/overview" />
          </Suspense>
        </div>
      </div>

      {overview.failures.length > 0 && (
        <Notice tone="warning">
          {overview.failures.length} account{overview.failures.length === 1 ? "" : "s"} couldn&apos;t be loaded and{" "}
          {overview.failures.length === 1 ? "is" : "are"} left out of these totals:{" "}
          {overview.failures.map((f) => f.accountName).join(", ")}.
        </Notice>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title="Net worth by account"
          subtitle="Hover a slice to see its share"
          action={<DetailsLink href="/overview#by-account" />}
        >
          <AccountDonut accounts={overview.accounts} currency={overview.currency} />
        </Card>
        <Card
          title="Gainers and losers"
          subtitle="Unrealized, since purchase"
          action={<DetailsLink href="/overview#movers" />}
        >
          <Movers
            gainers={overview.gainers.slice(0, 3)}
            losers={overview.losers.slice(0, 3)}
            currency={overview.currency}
          />
        </Card>
      </div>
    </div>
  );
}
