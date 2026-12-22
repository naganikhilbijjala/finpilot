import Link from "next/link";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { PageHeader } from "@/components/ui/PageHeader";
import { sharesFor, SharingTableMissingError, type Share } from "@/lib/sharing/store";
import { getViewingAs } from "@/lib/sharing/viewer";
import { getCurrentUser } from "@/lib/supabase/server";
import { exitSharedPortfolio, viewSharedPortfolio } from "./actions";

export const dynamic = "force-dynamic";

const since = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export default async function SharedWithMePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await getCurrentUser();
  if (!user?.email) redirect("/login?next=%2Fshared");

  const { error } = await searchParams;
  const viewing = await getViewingAs();
  let shares: Share[] = [];
  let setupError: string | null = null;
  try {
    shares = await sharesFor(user.email);
  } catch (err) {
    setupError = err instanceof SharingTableMissingError ? err.message : "Couldn't load shared portfolios.";
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Shared with me"
        description="Portfolios people have shared with you. Viewing is read-only, they can see when you looked, and they can stop sharing any time."
      />
      {setupError && <Notice tone="error">{setupError}</Notice>}
      {error === "not-shared" && <Notice tone="warning">That portfolio isn&apos;t shared with you (any more).</Notice>}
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
              No one has shared with you yet. They can, under Settings,{" "}
              <Link href="/settings/sharing" className="font-semibold text-primary-700 underline underline-offset-2">
                Sharing
              </Link>
              , using the email you sign in with ({user.email}).
            </p>
          ) : (
            <ul className="divide-y divide-gray-100 px-5 pb-2 sm:px-6">
              {shares.map((s) => (
                <li key={s.userId} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-gray-900">{s.email}</p>
                    <p className="text-xs text-gray-500">Shared since {since(s.sharedAt)}</p>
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
