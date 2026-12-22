import { Card } from "@/components/ui/Card";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { loadRealized } from "@/lib/returns/loadRealized";
import { describeError } from "@/lib/snaptrade/errors";
import { RealizedTable } from "./RealizedTable";

const TITLE = "Realized gains and dividends";
const SUBTITLE = "From sales (matched oldest shares first) and dividends, across your history";

export async function RealizedSection({ viewKey }: { viewKey: string }) {
  let body;
  try {
    const r = await loadRealized(viewKey);
    body = (
      <>
        <RealizedTable rows={r.rows} year={r.year} />
        <p className="px-5 pb-5 text-xs text-gray-500 sm:px-6">
          Options count when closed: sold, bought back, expired, assigned or exercised (assigned and exercised contracts
          close at $0 here; for taxes their premium moves into the stock&apos;s cost instead). Your broker may match
          sales to purchases differently, so its tax forms are the final word.
          {r.failures.length > 0 &&
            ` Left out (history unavailable): ${r.failures.map((f) => f.accountName).join(", ")}.`}
        </p>
      </>
    );
  } catch (err) {
    body = (
      <p className="px-5 pb-5 text-sm text-gray-600 sm:px-6">Couldn&apos;t load your history: {describeError(err)}.</p>
    );
  }
  return (
    <Card id="realized" title={TITLE} subtitle={SUBTITLE} flush>
      {body}
    </Card>
  );
}

export function RealizedSectionSkeleton() {
  return (
    <div id="realized">
      <CardSkeleton height="h-48" />
    </div>
  );
}
