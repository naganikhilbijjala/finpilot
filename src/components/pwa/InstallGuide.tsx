"use client";

import { Card } from "@/components/ui/Card";
import { IosInstallSteps } from "./InstallSteps";
import { useInstall } from "./useInstall";

const step =
  "flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary-100 text-xs font-semibold text-primary-700";

function AndroidSteps() {
  return (
    <ol className="space-y-2 text-sm text-gray-600">
      {[
        <>Open FinScope in Chrome.</>,
        <>
          Tap the <span className="font-semibold text-gray-900">⋮</span> menu (top right).
        </>,
        <>
          Tap <span className="font-semibold text-gray-900">Add to Home screen</span> or{" "}
          <span className="font-semibold text-gray-900">Install app</span>, then{" "}
          <span className="font-semibold text-gray-900">Install</span>.
        </>,
      ].map((s, i) => (
        <li key={i} className="flex gap-2.5">
          <span className={step}>{i + 1}</span>
          <span className="leading-6">{s}</span>
        </li>
      ))}
    </ol>
  );
}

/** Install help for this device first, then the other platforms. */
export function InstallGuide() {
  const { installed, ios, prompt, ready, clearPrompt } = useInstall();
  if (!ready) return null;

  const install = async () => {
    if (!prompt) return;
    await prompt.prompt();
    await prompt.userChoice;
    clearPrompt();
  };

  return (
    <div className="space-y-6">
      {installed && (
        <Card title="You're using the app">
          <p className="text-sm text-gray-600">FinScope is installed on this device. Updates arrive automatically.</p>
        </Card>
      )}
      {!installed && prompt && (
        <Card title="Install on this device">
          <button
            type="button"
            onClick={install}
            className="rounded-xl bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700"
          >
            Install FinScope
          </button>
        </Card>
      )}
      <div className="grid gap-6 md:grid-cols-2">
        <Card
          title="iPhone and iPad"
          subtitle={ios && !installed ? "Steps for the browser you're using now" : "In Safari"}
        >
          <IosInstallSteps browser={ios ?? "safari26"} />
          {(ios ?? "safari26") === "safari26" && (
            <p className="mt-3 text-xs text-gray-500">
              On iOS 18 or earlier, the <span className="font-medium">Share</span> button is right in Safari&apos;s
              toolbar, with no ··· step.
            </p>
          )}
        </Card>
        <Card title="Android" subtitle="In Chrome, Edge or Samsung Internet">
          <AndroidSteps />
        </Card>
      </div>
    </div>
  );
}
