import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { UniverseProvider } from "@/components/screener/UniverseProvider";
import { getCustomStocks } from "@/lib/screener/custom";
import { hasBrokerage } from "@/lib/snaptrade/access";
import { getCurrentUser } from "@/lib/supabase/server";
import { signOut } from "./actions";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const email = user.email ?? "Account";
  const [custom, brokerage] = await Promise.all([getCustomStocks(), hasBrokerage()]);
  return (
    <UniverseProvider custom={custom}>
      <AppShell email={email} brokerage={brokerage} signOut={signOut}>
        {children}
      </AppShell>
    </UniverseProvider>
  );
}
