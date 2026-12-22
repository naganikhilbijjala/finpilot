"use client";

import { useActionState } from "react";
import { setSharing, type SharingState } from "@/app/(dashboard)/settings/sharing/actions";

/** The sharing switch. Submits immediately; the server is the source of truth. */
export function SharingToggle({ shared }: { shared: boolean }) {
  const [state, action, pending] = useActionState<SharingState | null, FormData>(setSharing, null);
  // The page re-renders with the saved value after each change.
  const on = shared;

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="share" value={on ? "off" : "on"} />
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-gray-900">Share my portfolio with the admin</p>
          <p className="mt-0.5 text-sm text-gray-600">
            {on ? "On. The admin can view your portfolio, read-only." : "Off. Only you can see your portfolio."}
          </p>
        </div>
        <button
          type="submit"
          role="switch"
          aria-checked={on}
          aria-label="Share my portfolio with the admin"
          disabled={pending}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 disabled:opacity-60 ${
            on ? "bg-primary-600" : "bg-gray-300"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-6" : "translate-x-1"}`}
          />
        </button>
      </div>
      {state && (
        <p role="status" className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}>
          {state.message}
        </p>
      )}
    </form>
  );
}
