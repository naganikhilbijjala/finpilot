import Link from "next/link";
import { LogoMark } from "@/components/layout/Logo";

export const metadata = { title: "Page not found - FinScope" };

/**
 * Shown for any address with no page behind it (a mistyped or shortened link).
 * Static on purpose: the dashboard link sends signed-out visitors to sign in.
 */
export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-6 py-12">
      <div className="w-full max-w-sm text-center">
        <LogoMark className="mx-auto h-14 w-14" />
        <h1 className="mt-6 text-2xl font-semibold tracking-tight text-gray-900">This page doesn&apos;t exist</h1>
        <p className="mt-2 text-sm text-gray-600">
          The link may be mistyped or cut short. Your portfolio is a tap away.
        </p>
        <div className="mt-8 space-y-3">
          <Link
            href="/dashboard"
            className="block w-full rounded-xl bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-primary-700"
          >
            Go to my dashboard
          </Link>
          <Link
            href="/signup"
            className="block w-full rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-800 shadow-sm hover:bg-gray-50"
          >
            Create a free account
          </Link>
        </div>
        <p className="mt-4 text-xs text-gray-500">Not signed in? The dashboard link takes you to sign in first.</p>
      </div>
    </main>
  );
}
