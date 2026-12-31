import { Suspense, type ReactNode } from "react";
import { JumpHighlighter } from "@/components/nav/JumpHighlighter";
import { NavProgress } from "@/components/nav/NavProgress";
import {
  BankIcon,
  ChartIcon,
  DocumentIcon,
  HomeIcon,
  KeyIcon,
  LayersIcon,
  LogoutIcon,
  PercentIcon,
  PhoneIcon,
  PlusIcon,
  ShieldIcon,
  SparkIcon,
  TrophyIcon,
  UploadIcon,
  UsersIcon,
  WalletIcon,
} from "@/components/ui/Icons";
import { StockSearch } from "@/components/screener/StockSearch";
import { Logo } from "./Logo";
import { InstallPrompt } from "@/components/pwa/InstallPrompt";
import { MobileNav } from "./MobileNav";
import { ThemeSwitch } from "@/components/theme/ThemeSwitch";
import { ViewingBanner } from "@/components/sharing/ViewingBanner";
import { NavLinks, type NavSection } from "./NavLinks";

interface NavOptions {
  brokerage: boolean;
  /** Viewing someone's shared portfolio: only pages that read their data. */
  viewing: boolean;
}

function buildSections({ brokerage, viewing }: NavOptions): NavSection[] {
  const sections: NavSection[] = [{ items: [{ href: "/dashboard", label: "Dashboard", icon: <HomeIcon /> }] }];
  if (!brokerage) {
    if (!viewing) {
      sections.push({
        title: "Brokerage",
        items: [{ href: "/settings/brokerage", label: "Connect brokerage", icon: <KeyIcon /> }],
      });
    }
  } else {
    sections.push({
      title: "Brokerage",
      items: [
        { href: "/overview", label: "Overview", icon: <WalletIcon /> },
        { href: "/checkup", label: "Checkup", icon: <ShieldIcon /> },
        { href: "/tax-losses", label: "Tax-loss finder", icon: <PercentIcon /> },
        { href: "/exposure", label: "Stock exposure", icon: <LayersIcon /> },
        { href: "/filings", label: "Company filings", icon: <DocumentIcon /> },
        { href: "/performance", label: "Performance", icon: <ChartIcon /> },
        { href: "/returns", label: "Returns", icon: <PercentIcon /> },
        { href: "/accounts", label: "Accounts", icon: <BankIcon /> },
        ...(viewing
          ? []
          : [
              { href: "/settings/accounts", label: "Account groups", icon: <UsersIcon /> },
              { href: "/settings/brokerage", label: "Brokerage key", icon: <KeyIcon /> },
            ]),
      ],
    });
  }
  sections.push({
    title: "Research",
    items: [
      { href: "/screener", label: "Screener", icon: <SparkIcon /> },
      { href: "/investors", label: "Top investors", icon: <TrophyIcon /> },
      { href: "/funds", label: "Fund track records", icon: <ChartIcon /> },
    ],
  });
  if (!viewing) {
    sections.push({
      title: "Manual portfolio",
      items: [
        { href: "/portfolio/add", label: "Add transaction", icon: <PlusIcon /> },
        { href: "/portfolio/import", label: "Import CSV", icon: <UploadIcon /> },
      ],
    });
  }
  sections.push({
    items: [
      { href: "/shared", label: "Shared with me", icon: <UsersIcon /> },
      ...(viewing ? [] : [{ href: "/settings/sharing", label: "Sharing", icon: <UsersIcon /> }]),
      { href: "/install", label: "Get the app", icon: <PhoneIcon /> },
    ],
  });
  return sections;
}

function SidebarBody({ email, signOut, nav }: { email: string; signOut: () => Promise<void>; nav: NavOptions }) {
  const brokerage = nav.brokerage;
  return (
    <div className="flex h-full flex-col">
      <div className="flex-1">
        <div className="mb-5 px-1">
          <StockSearch />
          <div className="mt-3">
            <ThemeSwitch />
          </div>
        </div>
        <NavLinks sections={buildSections(nav)} />
      </div>
      <div className="mt-6 border-t border-gray-200/80 pt-4">
        <div className="flex items-center gap-3 px-1">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-100 text-sm font-semibold uppercase text-primary-700">
            {email.charAt(0)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-gray-900">{email}</p>
            <p className="text-xs text-gray-500">{brokerage ? "Brokerage connected" : "Manual portfolio"}</p>
          </div>
        </div>
        <form action={signOut} className="mt-3">
          <button
            type="submit"
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
          >
            <LogoutIcon className="h-5 w-5 text-gray-400" />
            Sign out
          </button>
        </form>
      </div>
    </div>
  );
}

export function AppShell({
  email,
  brokerage,
  signOut,
  viewingEmail = null,
  children,
}: {
  email: string;
  brokerage: boolean;
  signOut: () => Promise<void>;
  /** Set while the admin views someone's shared portfolio. */
  viewingEmail?: string | null;
  children: ReactNode;
}) {
  const sidebar = <SidebarBody email={email} signOut={signOut} nav={{ brokerage, viewing: viewingEmail !== null }} />;

  return (
    <div
      className="min-h-screen lg:pl-64"
      // The phone header sits below the viewing banner.
      style={viewingEmail ? ({ "--banner-h": "2.5rem" } as React.CSSProperties) : undefined}
    >
      {viewingEmail && <ViewingBanner email={viewingEmail} />}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-gray-200/80 bg-white px-3 py-5 lg:flex">
        <div className="mb-8 px-2">
          <Logo href="/dashboard" />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{sidebar}</div>
      </aside>

      <MobileNav>{sidebar}</MobileNav>

      <main className="mx-auto max-w-6xl px-4 py-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:py-10">
        {children}
      </main>
      {!viewingEmail && <InstallPrompt />}
      <Suspense fallback={null}>
        <NavProgress />
      </Suspense>
      <JumpHighlighter />
    </div>
  );
}
