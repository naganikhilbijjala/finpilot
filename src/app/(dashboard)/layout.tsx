import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { withNext } from "@/lib/auth/next";
import { AppShell } from "@/components/layout/AppShell";
import { UniverseProvider } from "@/components/screener/UniverseProvider";
import { getCustomStocks } from "@/lib/screener/custom";
import { getViewingAs } from "@/lib/sharing/viewer";
import { hasBrokerage } from "@/lib/snaptrade/access";
import { isOwnerEmail } from "@/lib/snaptrade/owner";
import { getCurrentUser } from "@/lib/supabase/server";
import { signOut } from "./actions";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  // Signed out: sign in first, then come back to the page that was opened.
  if (!user) redirect(withNext("/login", (await headers()).get("x-finscope-path")));

  const email = user.email ?? "Account";
  const [custom, brokerage, viewing] = await Promise.all([getCustomStocks(), hasBrokerage(), getViewingAs()]);
  return (
    <UniverseProvider custom={custom}>
      <AppShell
        email={email}
        brokerage={brokerage}
        signOut={signOut}
        admin={isOwnerEmail(user.email)}
        viewingEmail={viewing?.email ?? null}
      >
        {children}
      </AppShell>
    </UniverseProvider>
  );
}
