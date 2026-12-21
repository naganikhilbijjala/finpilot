import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ConcentrationCard } from "@/components/checkup/ConcentrationCard";
import { FeeCheckCard } from "@/components/checkup/FeeCheckCard";
import { TradingCheckCard } from "@/components/checkup/TradingCheckCard";
import { ViewSwitcher } from "@/components/groups/ViewSwitcher";
import { BrokerageNotice } from "@/components/ui/BrokerageNotice";
import { PageHeader } from "@/components/ui/PageHeader";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { loadExposure } from "@/lib/exposure/load";
import { resolvePageView, type ResolvedView } from "@/lib/groups/views";
import { loadHistory } from "@/lib/returns/loadPerformance";
import { checkBrokerage } from "@/lib/snaptrade/access";

export const dynamic = "force-dynamic";
// The first visit reads transaction history, fund holdings and SEC fee reports.
export const maxDuration = 60;

export default async function CheckupPage({ searchParams }: { searchParams: Promise<{ view?: string | string[] }> }) {
  const access = await checkBrokerage();
  if (!access.ok && access.status === 401) redirect("/login");

  let scope: ResolvedView | null = null;
  let error: string | null = access.ok ? null : access.message;
  if (access.ok) {
    try {
      scope = await resolvePageView((await searchParams).view, "investments");
    } catch (err) {
      error = `Couldn't load your account groups. ${err instanceof Error ? err.message : ""}`;
    }
  }

  // Started once and shared: concentration and fees both read the exposure.
  const exposure = scope ? loadExposure(scope.include) : null;
  const history = scope ? loadHistory(scope.include) : null;
  // Each card reports its own failure; don't let an unawaited rejection crash the request.
  exposure?.catch(() => {});
  history?.catch(() => {});

  return (
    <div className="space-y-6">
      <PageHeader
        title="Checkup"
        actions={scope && <ViewSwitcher views={scope.views} active={scope.view.key} />}
        description="Three honest checks on habits that quietly cost investors the most: trading, concentration and fees. Ideas to consider, not advice."
      />
      <BrokerageNotice error={error} connect={!access.ok} />

      {exposure && history && (
        <>
          <Suspense fallback={<CardSkeleton height="h-56" />}>
            <TradingCheckCard history={history} />
          </Suspense>
          <Suspense fallback={<CardSkeleton height="h-48" />}>
            <ConcentrationCard exposure={exposure} />
          </Suspense>
          <Suspense fallback={<CardSkeleton height="h-72" />}>
            <FeeCheckCard exposure={exposure} />
          </Suspense>
        </>
      )}
    </div>
  );
}
