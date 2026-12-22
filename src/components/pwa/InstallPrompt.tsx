"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CloseIcon } from "@/components/ui/Icons";
import { IosInstallSteps } from "./InstallSteps";
import { useInstall } from "./useInstall";

const DISMISSED_KEY = "finscope:install-dismissed";
const SNOOZE_MS = 30 * 24 * 60 * 60 * 1000;

/** A small banner inviting phone users to add FinScope to their home screen. */
export function InstallPrompt() {
  const { installed, ios, prompt, ready, clearPrompt } = useInstall();
  const [snoozed, setSnoozed] = useState(true);
  const [small, setSmall] = useState(false);

  useEffect(() => {
    setSnoozed(Date.now() - Number(localStorage.getItem(DISMISSED_KEY) ?? 0) < SNOOZE_MS);
    // Phones and tablets only: on a desktop the browser's own install button is enough.
    setSmall(window.matchMedia("(max-width: 1023px)").matches);
  }, []);

  if (!ready || installed || snoozed || !small || (!ios && !prompt)) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISSED_KEY, String(Date.now()));
    setSnoozed(true);
  };
  const install = async () => {
    if (!prompt) return;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    clearPrompt();
    if (outcome !== "accepted") dismiss();
  };

  return (
    <div className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-md rounded-2xl border border-gray-200 bg-white p-4 shadow-elevated lg:hidden">
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" className="h-11 w-11 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-gray-900">Get the FinScope app</p>
          {ios ? (
            <div className="mt-2">
              <IosInstallSteps browser={ios} />
            </div>
          ) : (
            <>
              <p className="mt-0.5 text-sm text-gray-600">
                Add it to your home screen. It opens full screen, like an app.
              </p>
              <button
                type="button"
                onClick={install}
                className="mt-3 rounded-xl bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700"
              >
                Install
              </button>
            </>
          )}
          <p className="mt-3 text-xs text-gray-500">
            Later? It&apos;s always under{" "}
            <Link href="/install" onClick={dismiss} className="font-medium text-primary-700 underline">
              Get the app
            </Link>{" "}
            in the menu.
          </p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Not now"
          className="-m-1 rounded-lg p-1 text-gray-400 hover:bg-gray-100"
        >
          <CloseIcon />
        </button>
      </div>
    </div>
  );
}
