import { LocalTime } from "@/components/ui/LocalTime";

/**
 * When the numbers are from. SnapTrade copies holdings from each brokerage on
 * its own schedule (for many, about once a day), so a trade made today can
 * take until the next sync to show up, however recently FinScope fetched.
 */
export function SyncedNote({ fetchedAt, syncedAt }: { fetchedAt: string; syncedAt: (string | null)[] }) {
  const known = syncedAt.filter((s): s is string => Boolean(s)).sort();
  const oldest = known[0];
  return (
    <>
      {oldest ? (
        <>
          Holdings last synced from your brokerage <LocalTime iso={oldest} />
          {known.length > 1 && known.at(-1) !== oldest ? " (oldest account)" : ""}; trades made since then show up after
          the next sync. Fetched <LocalTime iso={fetchedAt} />.
        </>
      ) : (
        <>
          Fetched <LocalTime iso={fetchedAt} />. Trades show up after your brokerage&apos;s next sync with SnapTrade.
        </>
      )}
    </>
  );
}
