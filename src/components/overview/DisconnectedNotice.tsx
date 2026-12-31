import { Notice } from "@/components/ui/Notice";
import { getViewingAs } from "@/lib/sharing/viewer";
import { disconnectedBrokerages } from "@/lib/snaptrade/disconnected";
import { fetchSnapshot } from "@/lib/snaptrade/snapshot";

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "America/New_York",
  });

/** Warns that a brokerage's amounts are out of date because SnapTrade lost access to it. */
export async function DisconnectedNotice({ include = () => true }: { include?: (accountId: string) => boolean }) {
  let brokerages;
  try {
    const { accounts } = await fetchSnapshot();
    brokerages = disconnectedBrokerages(accounts.filter((s) => include(s.account.id)));
  } catch {
    return null; // The page reports SnapTrade errors itself.
  }
  if (brokerages.length === 0) return null;
  // Reconnecting is the owner's job, not a viewer's.
  const viewing = await getViewingAs();

  return (
    <Notice tone="warning">
      {brokerages.map((b) => (
        <p key={b.institution}>
          <span className="font-semibold">{b.institution} is disconnected.</span> Amounts for{" "}
          {b.accountNames.join(", ")} {b.syncedAt ? `were last updated ${day(b.syncedAt)}` : "are no longer updating"}, so
          totals that include {b.accountNames.length === 1 ? "it" : "them"} may be wrong.
        </p>
      ))}
      {!viewing && (
        <p className="mt-1">
          Reconnect in your{" "}
          <a
            href="https://snaptrade.com/personal"
            target="_blank"
            rel="noreferrer"
            className="font-semibold underline underline-offset-2"
          >
            SnapTrade account
          </a>{" "}
          to update them.
        </p>
      )}
    </Notice>
  );
}
