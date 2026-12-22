"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useCloseDrawer } from "@/components/nav/DrawerContext";

export interface NavItem {
  href: string;
  label: string;
  icon: ReactNode;
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

export function NavLinks({
  sections,
  onNavigate,
}: {
  sections: NavSection[];
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const closeDrawer = useCloseDrawer();
  // The item just clicked lights up straight away, before its page has loaded.
  const [pending, setPending] = useState<string | null>(null);
  useEffect(() => setPending(null), [pathname]);

  return (
    <nav className="flex flex-col gap-6" aria-label="Main">
      {sections.map((section, i) => (
        <div key={section.title ?? i}>
          {section.title && (
            <p className="mb-2 px-3 text-xs font-medium uppercase tracking-wider text-gray-400">
              {section.title}
            </p>
          )}
          <ul className="space-y-1">
            {section.items.map((item) => {
              const here = pathname === item.href || pathname.startsWith(`${item.href}/`);
              const loading = pending === item.href && !here;
              const active = pending ? pending === item.href : here;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => {
                      if (!here) setPending(item.href);
                      closeDrawer();
                      onNavigate?.();
                    }}
                    aria-current={active ? "page" : undefined}
                    className={`group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition active:scale-[0.98] ${
                      active
                        ? "bg-primary-50 text-primary-700"
                        : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                    }`}
                  >
                    <span
                      className={
                        active
                          ? "text-primary-600"
                          : "text-gray-400 group-hover:text-gray-600"
                      }
                    >
                      {item.icon}
                    </span>
                    <span className="flex-1">{item.label}</span>
                    {loading && (
                      <span
                        aria-label="Loading"
                        className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary-200 border-t-primary-600"
                      />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
