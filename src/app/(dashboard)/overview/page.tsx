import { redirect } from "next/navigation";
import { Suspense } from "react";
import { GainsRow, GainsRowSkeleton } from "@/components/overview/GainsRow";
import { RealizedSection, RealizedSectionSkeleton } from "@/components/overview/RealizedSection";
import { ViewSwitcher } from "@/components/groups/ViewSwitcher";
import { resolvePageView, type ResolvedView } from "@/lib/groups/views";
import { AccountDonut } from "@/components/overview/AccountDonut";
import { AccountHealth } from "@/components/overview/AccountHealth";
import { CashBreakdown } from "@/components/overview/CashBreakdown";
import { CombinedHoldings } from "@/components/overview/CombinedHoldings";
import { Movers } from "@/components/overview/Movers";
import { OptionsTable } from "@/components/overview/OptionsTable";
import { DisconnectedNotice } from "@/components/overview/DisconnectedNotice";
import { StatCards } from "@/components/overview/StatCards";
import { Card } from "@/components/ui/Card";
import { BrokerageNotice } from "@/components/ui/BrokerageNotice";
import { Notice } from "@/components/ui/Notice";
import { SyncedNote } from "@/components/overview/SyncedNote";
import { PageHeader } from "@/components/ui/PageHeader";
import { buildOverview, type Overview } from "@/lib/snaptrade/aggregate";
import { describeError } from "@/lib/snaptrade/errors";
import { checkBrokerage } from "@/lib/snaptrade/access";
import { filterSnapshot } from "@/lib/groups/groups";
import { fetchSnapshot } from "@/lib/snaptrade/snapshot";

// Brokerage data must be fresh per request, never statically rendered.
export const dynamic = "force-dynamic";

export default async function OverviewPage({ searchParams }: { searchParams: Promise<{ view?: string | string[] }> }) {
  const owner = await checkBrokerage();
  if (!owner.ok && owner.status === 401) redirect("/login");

  let overview: Overview | null = null;
  let scope: ResolvedView | null = null;
  let error: string | null = null;

  if (!owner.ok) {
    error = owner.message;
  } else {
    try {
      scope = await resolvePageView((await searchParams).view, "mine");
      overview = buildOverview(filterSnapshot(await fetchSnapshot(), scope.include));
    } catch (err) {
      console.error("SnapTrade snapshot failed:", describeError(err));
      error = `Could not fetch accounts from SnapTrade. ${describeError(err)}.`;
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        actions={scope && <ViewSwitcher views={scope.views} active={scope.view.key} />}
        description={
          overview ? (
            <SyncedNote fetchedAt={overview.fetchedAt} syncedAt={overview.accounts.map((a) => a.holdingsSyncedAt)} />
          ) : (
            "Everything you own across your brokerage accounts."
          )
        }
      />

      <BrokerageNotice error={error} connect={!owner.ok} />

      {overview && (
        <>
          <DisconnectedNotice include={scope?.include} />
          {overview.failures.length > 0 && (
            <Notice tone="warning">
              {overview.failures.length} account
              {overview.failures.length === 1 ? "" : "s"} couldn&apos;t be loaded and{" "}
              {overview.failures.length === 1 ? "is" : "are"} left out of these totals:{" "}
              {overview.failures.map((f) => f.accountName).join(", ")}.
            </Notice>
          )}
          {overview.excludedAccounts.length > 0 && (
            <Notice tone="warning">
              Left out of totals because they use a different currency:{" "}
              {overview.excludedAccounts.map((a) => `${a.name} (${a.currency})`).join(", ")}.
            </Notice>
          )}
          {overview.unpricedCount > 0 && (
            <Notice>
              {overview.unpricedCount} position{overview.unpricedCount === 1 ? "" : "s"} (such as options) have no price
              and aren&apos;t valued here.
            </Notice>
          )}

          <StatCards
            o={overview}
            valueLabel={
              // "My investments" is your whole net worth only when there's no emergency fund group.
              scope?.view.kind === "mine" ||
              (scope?.view.kind === "investments" && !scope.views.some((v) => v.kind === "mine"))
                ? "Net worth"
                : "Total value"
            }
          />

          {scope && (
            <Suspense fallback={<GainsRowSkeleton />}>
              <GainsRow viewKey={scope.view.key} unrealized={overview.unrealizedPnl} />
            </Suspense>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <Card id="by-account" title="Net worth by account" subtitle="Hover a slice to see its share">
              <AccountDonut accounts={overview.accounts} currency={overview.currency} />
            </Card>
            <Card id="cash" title="Cash vs invested">
              <CashBreakdown o={overview} />
            </Card>
          </div>

          <Card
            id="holdings"
            title="Holdings across all accounts"
            subtitle="The same ticker is combined across accounts"
            flush
          >
            <CombinedHoldings o={overview} />
          </Card>

          {overview.options.length > 0 && (
            <Card
              id="options"
              title="Open options"
              subtitle={`${overview.options.length} contract position${overview.options.length === 1 ? "" : "s"}, soonest expiry first. Gains count once closed.`}
              flush
            >
              <OptionsTable options={overview.options} />
            </Card>
          )}

          <Card id="movers" title="Gainers and losers" subtitle="Unrealized, since purchase">
            <Movers gainers={overview.gainers} losers={overview.losers} currency={overview.currency} />
          </Card>

          {scope && (
            <Suspense fallback={<RealizedSectionSkeleton />}>
              <RealizedSection viewKey={scope.view.key} />
            </Suspense>
          )}

          <Card id="health" title="Account health" subtitle="Connection and sync status per account">
            <AccountHealth o={overview} />
          </Card>
        </>
      )}
    </div>
  );
}
