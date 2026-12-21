import Link from "next/link";
import { Notice } from "./Notice";

/**
 * A brokerage page's problem: an invitation to connect when the user has no
 * SnapTrade key yet, otherwise the error itself.
 */
export function BrokerageNotice({ error, connect }: { error: string | null; connect: boolean }) {
  if (!error) return null;
  if (!connect) return <Notice tone="error">{error}</Notice>;
  return (
    <Notice tone="warning">
      {error}{" "}
      <Link href="/settings/brokerage" className="font-semibold underline underline-offset-2">
        Connect your brokerage
      </Link>
    </Notice>
  );
}
