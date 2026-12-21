import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BrokerageOverview } from "@/components/dashboard/BrokerageOverview";
import { FilingsPreview } from "@/components/dashboard/FilingsPreview";
import { GroupCards } from "@/components/dashboard/GroupCards";
import { ManualPortfolio } from "@/components/dashboard/ManualPortfolio";
import { PerformancePreview } from "@/components/dashboard/PerformancePreview";
import { Button } from "@/components/ui/Button";
import { PlusIcon, UploadIcon } from "@/components/ui/Icons";
import { Notice } from "@/components/ui/Notice";
import { PageHeader } from "@/components/ui/PageHeader";
import { CardSkeleton, StatsSkeleton } from "@/components/ui/Skeleton";
import { hasBrokerage } from "@/lib/snaptrade/access";
import { getCurrentUser } from "@/lib/supabase/server";

// Brokerage data must be fresh per request, never statically rendered.
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const connected = await hasBrokerage();
  const name = user.email?.split("@")[0] ?? "there";

  return (
    <div className="space-y-8">
      <PageHeader
        title="Dashboard"
        description={`Welcome back, ${name}. Here's where your money stands.`}
        actions={
          <>
            <Link href="/portfolio/import">
              <Button variant="outline">
                <UploadIcon className="h-4 w-4" /> Import CSV
              </Button>
            </Link>
            <Link href="/portfolio/add">
              <Button>
                <PlusIcon className="h-4 w-4" /> Add transaction
              </Button>
            </Link>
          </>
        }
      />

      {!connected && (
        <Notice>
          Want your brokerage accounts here too? Link them with your own free SnapTrade key.{" "}
          <Link href="/settings/brokerage" className="font-semibold text-primary-700 underline underline-offset-2">
            Connect your brokerage
          </Link>
        </Notice>
      )}

      {connected && (
        <>
          <Suspense
            fallback={
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <CardSkeleton height="h-16" />
                <CardSkeleton height="h-16" />
                <CardSkeleton height="h-16" />
              </div>
            }
          >
            <GroupCards />
          </Suspense>

          <Suspense
            fallback={
              <div className="space-y-6">
                <StatsSkeleton />
                <div className="grid gap-6 lg:grid-cols-2">
                  <CardSkeleton />
                  <CardSkeleton />
                </div>
              </div>
            }
          >
            <BrokerageOverview />
          </Suspense>

          <Suspense fallback={<CardSkeleton height="h-96" />}>
            <PerformancePreview />
          </Suspense>

          <Suspense fallback={<CardSkeleton height="h-72" />}>
            <FilingsPreview />
          </Suspense>
        </>
      )}

      <Suspense fallback={connected ? null : <StatsSkeleton />}>
        <ManualPortfolio userId={user.id} quietWhenEmpty={connected} />
      </Suspense>
    </div>
  );
}
