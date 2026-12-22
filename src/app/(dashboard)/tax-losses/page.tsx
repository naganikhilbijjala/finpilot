import { redirect } from "next/navigation";
import { HarvestPlanner } from "@/components/tax/HarvestPlanner";
import { BrokerageNotice } from "@/components/ui/BrokerageNotice";
import { Notice } from "@/components/ui/Notice";
import { PageHeader } from "@/components/ui/PageHeader";
import { checkBrokerage } from "@/lib/snaptrade/access";
import { fetchActivities } from "@/lib/snaptrade/activities";
import { fetchSnapshot } from "@/lib/snaptrade/snapshot";
import { scanForLosses, type AccountInput, type HarvestScan } from "@/lib/tax/harvest";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Today's date in US Eastern time, where the trading-day deadline is. */
const todayEastern = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });

function daysLeftInYear(today: string): number {
  const end = Date.parse(`${today.slice(0, 4)}-12-31T00:00:00Z`);
  return Math.round((end - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

export default async function TaxLossesPage() {
  const access = await checkBrokerage();
  if (!access.ok && access.status === 401) redirect("/login");

  const today = todayEastern();
  let scan: HarvestScan | null = null;
  let error: string | null = access.ok ? null : access.message;
  const missingHistory: string[] = [];
  if (access.ok) {
    try {
      const snapshot = await fetchSnapshot();
      // Every account counts for the wash-sale check, retirement accounts included.
      const inputs: AccountInput[] = await Promise.all(
        snapshot.accounts.map(async ({ account, positions, options }) => {
          const activities = await fetchActivities(account.id).catch(() => {
            missingHistory.push(account.name);
            return [];
          });
          return { account, positions, options, activities };
        }),
      );
      scan = scanForLosses(inputs, today);
    } catch (err) {
      error = `Couldn't load your accounts. ${err instanceof Error ? err.message : ""}`;
    }
  }
  const daysLeft = daysLeftInYear(today);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tax-loss finder"
        description="Holdings worth less than you paid, and how much tax selling them could save. Losses cancel gains, then up to $3,000 a year of income; the rest carries forward."
      />
      <BrokerageNotice error={error} connect={!access.ok} />

      {scan && (
        <>
          {daysLeft <= 45 && (
            <Notice tone={daysLeft <= 10 ? "warning" : "info"}>
              {daysLeft === 0
                ? `Today is the last trading day to realize losses for ${today.slice(0, 4)}.`
                : `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left: a sale has to go through by December 31 to count for ${today.slice(0, 4)}.`}
            </Notice>
          )}
          <HarvestPlanner candidates={scan.candidates} realized={scan.realized} today={today} />
          <div className="space-y-1.5 text-xs text-gray-500">
            {scan.shelteredAccounts.length > 0 && (
              <p>
                Left out as retirement accounts (losses there don&apos;t count): {scan.shelteredAccounts.join(", ")}.
                Their purchases still count for the wash-sale check.
              </p>
            )}
            {missingHistory.length > 0 && (
              <p>
                Couldn&apos;t read the transaction history of {missingHistory.join(", ")}, so holding periods and recent
                purchases there are unknown.
              </p>
            )}
            <p>
              Wash-sale rule: buying the same stock or fund (or one that&apos;s substantially identical) within 30 days
              before or after the sale, in any account, defers the loss. Turn off recurring buys and dividend
              reinvestment for anything you sell. To stay invested, buy something different, such as a broad index fund.
              Options count too: buying calls on a stock you just sold at a loss, or reopening an option contract you
              closed at a loss, can trigger it.
            </p>
            <p>
              Lots are matched oldest first, which is most brokers&apos; default; &ldquo;unknown&rdquo; means the
              history doesn&apos;t line up with the shares you hold (for example, shares transferred in). Estimates
              only, not tax advice; your broker&apos;s 1099-B is the final word.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
