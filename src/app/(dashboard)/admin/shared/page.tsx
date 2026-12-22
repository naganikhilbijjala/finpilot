import { notFound } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { PageHeader } from "@/components/ui/PageHeader";
import { listShares, SharingTableMissingError, type Share } from "@/lib/sharing/store";
import { getViewingAs } from "@/lib/sharing/viewer";
import { checkOwner } from "@/lib/snaptrade/owner";
import { exitSharedPortfolio, viewSharedPortfolio } from "./actions";

export const dynamic = "force-dynamic";

const since = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export default async function SharedPortfoliosPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  // Admin only; to everyone else this page doesn't exist.
  if (!(await checkOwner()).ok) notFound();

  const { error } = await searchParams;
  const viewing = await getViewingAs();
  let shares: Share[] = [];
  let setupError: string | null = null;
  try {
    shares = await listShares();
  } catch (err) {
    setupError = err instanceof SharingTableMissingError ? err.message : "Couldn't load shared portfolios.";
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Shared portfolios"
        description="People who've chosen to share their portfolio with you. Viewing is read-only, each visit is shown to them, and they can stop sharing any time."
      />
      {setupError && <Notice tone="error">{setupError}</Notice>}
      {error === "not-shared" && (
        <Notice tone="warning">That person isn&apos;t sharing their portfolio (any more).</Notice>
      )}
      {viewing && (
        <Notice>
          You&apos;re viewing {viewing.email}&apos;s portfolio.{" "}
          <form action={exitSharedPortfolio} className="inline">
            <button type="submit" className="font-semibold text-primary-700 underline underline-offset-2">
              Back to my own
            </button>
          </form>
        </Notice>
      )}

      {!setupError && (
        <Card flush>
          {shares.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-gray-600 sm:px-6">
              No one is sharing yet. People turn it on under Settings, Sharing.
            </p>
          ) : (
            <ul className="divide-y divide-gray-100 px-5 pb-2 sm:px-6">
              {shares.map((s) => (
                <li key={s.userId} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-gray-900">{s.email}</p>
                    <p className="text-xs text-gray-500">Sharing since {since(s.sharedAt)}</p>
                  </div>
                  <form action={viewSharedPortfolio}>
                    <input type="hidden" name="userId" value={s.userId} />
                    <button
                      type="submit"
                      className="rounded-xl bg-primary-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-700 active:scale-[0.98]"
                    >
                      {viewing?.userId === s.userId ? "Viewing" : "View portfolio"}
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
