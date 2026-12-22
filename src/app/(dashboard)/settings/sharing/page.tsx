import Link from "next/link";
import { redirect } from "next/navigation";
import { ShareForm } from "@/components/sharing/ShareForm";
import { Card } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { PageHeader } from "@/components/ui/PageHeader";
import { grantsByOwner, recentViews, SharingTableMissingError, type Grant, type View } from "@/lib/sharing/store";
import { getViewingAs, READ_ONLY_MESSAGE } from "@/lib/sharing/viewer";
import { getCurrentUser } from "@/lib/supabase/server";
import { stopSharingWith } from "./actions";

export const dynamic = "force-dynamic";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/New_York",
    timeZoneName: "short",
  });
const since = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export default async function SharingPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Fsettings%2Fsharing");

  const header = (
    <PageHeader
      title="Sharing"
      description="Let people you choose look at your portfolio, read-only. You can stop sharing with anyone at any time."
    />
  );
  if (await getViewingAs()) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        {header}
        <Notice>{READ_ONLY_MESSAGE}</Notice>
      </div>
    );
  }

  let grants: Grant[] = [];
  let views: View[] = [];
  let setupError: string | null = null;
  try {
    [grants, views] = await Promise.all([grantsByOwner(user.id), recentViews(user.id)]);
  } catch (err) {
    setupError = err instanceof SharingTableMissingError ? err.message : "Couldn't load your sharing settings.";
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {header}
      {setupError && <Notice tone="error">{setupError}</Notice>}

      {!setupError && (
        <>
          <Card>
            <ShareForm />
            <div className="mt-5 border-t border-gray-100 pt-4">
              <p className="text-sm font-semibold text-gray-900">Shared with</p>
              {grants.length === 0 ? (
                <p className="mt-1 text-sm text-gray-600">No one. Only you can see your portfolio.</p>
              ) : (
                <ul className="mt-1 divide-y divide-gray-100">
                  {grants.map((g) => (
                    <li key={g.viewerEmail} className="flex items-center justify-between gap-4 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm text-gray-900">{g.viewerEmail}</p>
                        <p className="text-xs text-gray-500">Since {since(g.sharedAt)}</p>
                      </div>
                      <form action={stopSharingWith}>
                        <input type="hidden" name="email" value={g.viewerEmail} />
                        <button
                          type="submit"
                          className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 transition hover:border-red-300 hover:bg-red-50 hover:text-red-700 active:scale-95"
                        >
                          Stop sharing
                        </button>
                      </form>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>

          <Card title="What they see and can do">
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-gray-700">
              <li>
                Everything you see in FinScope: accounts, holdings, options, performance, returns, Checkup and the
                tax-loss finder.
              </li>
              <li>Read-only: they can&apos;t change your settings, groups or key, or trade.</li>
              <li>Your SnapTrade key is never shown to them; it stays encrypted on the server.</li>
              <li>Stopping ends their access straight away, even mid-visit.</li>
              <li>
                Sharing is one way. To see someone else&apos;s portfolio, they share theirs with you; it then shows up
                under{" "}
                <Link href="/shared" className="font-semibold text-primary-700 underline underline-offset-2">
                  Shared with me
                </Link>
                .
              </li>
            </ul>
          </Card>

          <Card title="Who looked, and when" subtitle="Each time someone opened your portfolio">
            {views.length === 0 ? (
              <p className="text-sm text-gray-600">No one yet.</p>
            ) : (
              <ul className="space-y-1 text-sm text-gray-700">
                {views.map((v, i) => (
                  <li key={`${v.at}-${i}`} className="flex flex-wrap justify-between gap-x-4">
                    <span className="truncate">{v.by ?? "Admin"}</span>
                    <span className="num text-gray-500">{when(v.at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
