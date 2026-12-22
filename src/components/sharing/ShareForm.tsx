"use client";

import { useActionState, useEffect, useRef } from "react";
import { shareWith, type SharingState } from "@/app/(dashboard)/settings/sharing/actions";

/** Adds a person to share with, by email. */
export function ShareForm() {
  const [state, action, pending] = useActionState<SharingState | null, FormData>(shareWith, null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) form.current?.reset();
  }, [state]);

  return (
    <form ref={form} action={action} className="space-y-2">
      <label htmlFor="share-email" className="block text-sm font-semibold text-gray-900">
        Share with someone
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="share-email"
          name="email"
          type="email"
          required
          autoComplete="off"
          placeholder="Their email, the one they sign in with"
          className="min-w-0 flex-1 rounded-xl border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30"
        />
        <button
          type="submit"
          disabled={pending}
          className="rounded-xl bg-primary-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-700 active:scale-[0.98] disabled:opacity-60"
        >
          {pending ? "Sharing…" : "Share"}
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
