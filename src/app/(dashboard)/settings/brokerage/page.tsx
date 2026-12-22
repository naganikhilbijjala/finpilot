import { redirect } from "next/navigation";
import { getViewingAs } from "@/lib/sharing/viewer";
import { BrokerageKeyForm } from "@/components/brokerage/BrokerageKeyForm";
import { Card } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { PageHeader } from "@/components/ui/PageHeader";
import { hasEncryptionKey } from "@/lib/crypto/sealed";
import { getBrokerageAccess } from "@/lib/snaptrade/access";

export const dynamic = "force-dynamic";
// Saving checks the key with SnapTrade, which can take a few seconds.
export const maxDuration = 30;

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });

export default async function BrokerageSettingsPage() {
  // Someone else's settings aren't shown or changed in a shared view.
  if (await getViewingAs()) redirect("/overview");
  const access = await getBrokerageAccess();
  if (access.state === "signed-out") redirect("/login");
  const saved = access.state === "connected" && access.source === "saved";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Brokerage"
        description="Link your own brokerage accounts with your free SnapTrade Personal key. Only you see your accounts."
      />

      {!hasEncryptionKey() && (
        <Notice tone="error">
          The server isn&apos;t set up to store keys yet: BROKERAGE_ENCRYPTION_KEY is missing. Set it to the output of{" "}
          <code>openssl rand -base64 32</code> and redeploy.
        </Notice>
      )}

      <Card title="Status">
        {access.state === "connected" && access.source === "saved" && (
          <p className="text-sm text-gray-700">
            <span className="font-semibold text-emerald-700">Connected</span> with your key (client ID ending{" "}
            <code>{access.hint}</code>), saved {access.savedAt ? shortDate(access.savedAt) : ""}.
          </p>
        )}
        {access.state === "connected" && access.source === "server" && (
          <p className="text-sm text-gray-700">
            <span className="font-semibold text-emerald-700">Connected</span> with the key in the server&apos;s settings
            (you&apos;re the app owner). Saving your key here stores it encrypted and takes over from the server key.
          </p>
        )}
        {access.state === "not-connected" && (
          <p className="text-sm text-gray-700">Not connected yet. Follow the steps below; it takes a few minutes.</p>
        )}
        {access.state === "unreadable" && <Notice tone="error">{access.message}</Notice>}
      </Card>

      <Card title="Get your SnapTrade Personal key">
        <ol className="list-decimal space-y-2 pl-5 text-sm text-gray-700">
          <li>
            Sign up for SnapTrade Personal at{" "}
            <a href="https://snaptrade.com/personal" target="_blank" rel="noreferrer" className="font-medium text-primary-700 underline underline-offset-2">
              snaptrade.com/personal
            </a>{" "}
            (free for your own accounts).
          </li>
          <li>In SnapTrade, link your brokerage accounts. You sign in to your broker there, never in this app.</li>
          <li>Create a Personal API key in SnapTrade and copy its Client ID and Consumer key.</li>
          <li>Paste both below. The app checks them with SnapTrade before saving.</li>
        </ol>
      </Card>

      <Card title={saved ? "Replace or remove your key" : "Your key"}>
        <BrokerageKeyForm hasSavedKey={saved} />
      </Card>

      <Card title="How your key is protected">
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-gray-700">
          <li>
            It&apos;s encrypted on the server (AES-256-GCM) before it&apos;s stored. The encryption key is kept in the
            server&apos;s settings, never in the database, so the database alone can&apos;t reveal it.
          </li>
          <li>Each saved key is locked to your account: it can&apos;t be read on anyone else&apos;s.</li>
          <li>It&apos;s never sent back to your browser or written to logs, and no other user can see your accounts.</li>
          <li>The app only reads your accounts. It never places trades.</li>
          <li>
            The person who runs this app controls the server and its encryption key, so you&apos;re trusting them with
            your key, as with any app you give access to.
          </li>
          <li>
            Removing the key here deletes it from the app. To cut off access completely, also delete the key in
            SnapTrade.
          </li>
        </ul>
      </Card>
    </div>
  );
}
