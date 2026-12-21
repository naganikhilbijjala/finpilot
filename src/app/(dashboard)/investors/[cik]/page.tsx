import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { after } from "next/server";
import { AutoRefresh } from "@/components/investors/AutoRefresh";
import { ManagerDetail } from "@/components/investors/ManagerDetail";
import { ArrowRightIcon } from "@/components/ui/Icons";
import { Notice } from "@/components/ui/Notice";
import { PageHeader } from "@/components/ui/PageHeader";
import { loadManagerReport, refreshManagerReport, StillBuildingError } from "@/lib/investors/load";
import { isFresh } from "@/lib/investors/stored";
import { findManager } from "@/lib/investors/managers";
import { loadOwnedTickers } from "@/lib/investors/owned";
import type { ManagerReport } from "@/lib/investors/report";
import { hasSecAgent } from "@/lib/sec/client";
import { getCurrentUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface Loaded {
  report: ManagerReport | null;
  error: string | null;
  building?: boolean;
}

async function loadReport(cik: number): Promise<Loaded> {
  if (!hasSecAgent()) return { report: null, error: "Set SEC_USER_AGENT to read 13F filings" };
  try {
    // Show a stored report straight away, even an old one, and rebuild it after responding.
    const report = await loadManagerReport(cik, { acceptStale: true });
    if (!isFresh(report)) after(() => refreshManagerReport(cik).then(() => undefined, () => undefined));
    return { report, error: null };
  } catch (err) {
    if (err instanceof StillBuildingError) return { report: null, error: null, building: true };
    console.error(`Investor report ${cik} failed:`, err);
    return { report: null, error: err instanceof Error ? err.message : "Couldn't load this manager's filings" };
  }
}

export default async function ManagerPage({ params }: { params: Promise<{ cik: string }> }) {
  if (!(await getCurrentUser())) redirect("/login");
  const manager = findManager(Number((await params).cik));
  if (!manager) notFound();

  const [owned, result] = await Promise.all([loadOwnedTickers(), loadReport(manager.cik)]);
  const { report, error, building } = result;

  return (
    <div className="space-y-6">
      <Link href="/investors" className="inline-flex items-center gap-1 text-sm font-medium text-primary-600 hover:text-primary-700">
        <ArrowRightIcon className="h-4 w-4 rotate-180" /> All investors
      </Link>
      <PageHeader title={manager.name} description={`${manager.person} · ${manager.style}`} />
      {manager.note && <Notice>{manager.note}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      {building && (
        <>
          <Notice>
            Still reading ten years of filings for {manager.name}. This page refreshes itself and picks up where it
            left off; it only takes this long the first time.
          </Notice>
          <AutoRefresh />
        </>
      )}
      {report && <ManagerDetail manager={manager} report={report} owned={owned} />}
      <p className="text-xs text-gray-500">
        Source: Form 13F filings on{" "}
        <a
          className="underline hover:text-gray-700"
          href={`https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${manager.cik}&type=13F-HR`}
          target="_blank"
          rel="noopener noreferrer"
        >
          sec.gov
        </a>
        . Not investment advice.
      </p>
    </div>
  );
}
