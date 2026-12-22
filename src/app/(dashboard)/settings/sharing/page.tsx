import Link from "next/link";
import { redirect } from "next/navigation";
import { SharingToggle } from "@/components/sharing/SharingToggle";
import { Card } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { PageHeader } from "@/components/ui/PageHeader";
import { getShare, recentViews, SharingTableMissingError } from "@/lib/sharing/store";
import { getViewingAs, READ_ONLY_MESSAGE } from "@/lib/sharing/viewer";
import { isOwnerEmail } from "@/lib/snaptrade/owner";
import { getCurrentUser } from "@/lib/supabase/server";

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

export default async function SharingPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Fsettings%2Fsharing");

  const header = (
    <PageHeader
      title="Sharing"
      description="Let the app's admin look at your portfolio, for example when you want help with it. You can stop any time."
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
  if (isOwnerEmail(user.email)) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        {header}
        <Notice>
          You&apos;re the admin. Portfolios people share with you are under{" "}
          <Link href="/admin/shared" className="font-semibold text-primary-700 underline underline-offset-2">
            Shared portfolios
          </Link>
          .
        </Notice>
      </div>
    );
  }

  let share = null;
  let views: string[] = [];
  let setupError: string | null = null;
  try {
    [share, views] = await Promise.all([getShare(user.id), recentViews(user.id)]);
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
            <SharingToggle shared={share !== null} />
          </Card>

          <Card title="What the admin sees and can do">
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-gray-700">
              <li>
                Everything you see in FinScope: accounts, holdings, options, performance, returns, Checkup and the
                tax-loss finder.
              </li>
              <li>Read-only: they can&apos;t change your settings, groups or key, or trade.</li>
              <li>Your SnapTrade key is never shown to them; it stays encrypted on the server.</li>
              <li>Turning sharing off ends their access straight away, even mid-visit.</li>
            </ul>
          </Card>

          <Card title="When the admin looked" subtitle="Each time they opened your portfolio">
            {views.length === 0 ? (
              <p className="text-sm text-gray-600">Never.</p>
            ) : (
              <ul className="space-y-1 text-sm text-gray-700">
                {views.map((v) => (
                  <li key={v} className="num">
                    {when(v)}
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
