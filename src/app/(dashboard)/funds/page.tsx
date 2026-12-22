import { redirect } from "next/navigation";
import { FundRecordsTable } from "@/components/funds/FundRecordsTable";
import { Notice } from "@/components/ui/Notice";
import { PageHeader } from "@/components/ui/PageHeader";
import records from "@/data/fundRecords.json";
import type { FundRecordsFile } from "@/lib/funds/riskReturn";
import { getCurrentUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const data = records as FundRecordsFile;

export default async function FundsPage() {
  if (!(await getCurrentUser())) redirect("/login");
  return (
    <div className="space-y-6">
      <PageHeader
        title="Fund track records"
        description={`How every US mutual fund and ETF did against the S&P 500 after fees, year by year from ${data.calendarYears.at(
          -1,
        )} to ${data.calendarYears[0]}, and its average per year over that stretch. Funds report full calendar years once a year, so ${
          Number(data.asOf.slice(0, 4)) + 1
        } so far isn't included.`}
      />
      <Notice>
        These are the funds still around today. Funds that did badly are often closed or merged away, so the real share
        that beat the index is lower than shown. Bond, international and mixed funds aren&apos;t trying to match the
        S&amp;P 500; compare them within their own group. Past results don&apos;t predict future ones: few of the top
        funds of one decade lead the next.
      </Notice>
      <FundRecordsTable data={data} />
      <p className="text-xs text-gray-500">
        Source: SEC mutual fund prospectus risk/return data sets ({data.sources.join(", ")}). Returns are before taxes
        and without one-time sales charges; the class shown is the one with the longest record, then the lowest fee.
        Funds that haven&apos;t filed their {data.asOf.slice(0, 4)} figures yet (some update in December, such as VGT
        and SCHD) appear after the next refresh. Gold and crypto trusts and older trusts like SPY don&apos;t file these.
      </p>
    </div>
  );
}
