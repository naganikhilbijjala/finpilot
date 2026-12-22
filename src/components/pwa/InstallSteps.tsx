"use client";

import { useState, type ReactNode } from "react";
import type { IosBrowser } from "@/lib/pwa/iosInstall";

const Strong = ({ children }: { children: ReactNode }) => (
  <span className="font-semibold text-gray-900">{children}</span>
);

function Glyph({ children, label }: { children: ReactNode; label: string }) {
  return (
    <span
      role="img"
      aria-label={label}
      className="mx-0.5 inline-flex h-6 min-w-6 -translate-y-px items-center justify-center rounded-md border border-gray-300 bg-gray-50 px-1 align-middle text-gray-700"
    >
      {children}
    </span>
  );
}

export const ShareGlyph = () => (
  <Glyph label="Share">
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M10 13V3m0 0L6.5 6.5M10 3l3.5 3.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 9H5a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-6a1 1 0 0 0-1-1h-1" strokeLinecap="round" />
    </svg>
  </Glyph>
);

const MoreGlyph = () => (
  <Glyph label="More">
    <span className="text-sm font-bold leading-none tracking-tighter">···</span>
  </Glyph>
);

/** Copies the page address so it can be pasted into Safari. */
function CopyLink({ small = false }: { small?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const url = window.location.origin + "/dashboard";
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.prompt("Copy this link, then paste it in Safari:", url);
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      className={`rounded-xl border border-gray-300 bg-white font-semibold text-gray-800 shadow-sm hover:bg-gray-50 ${small ? "px-2.5 py-1 text-xs" : "px-4 py-2 text-sm"}`}
    >
      {copied ? "Copied. Paste it in Safari" : "Copy link"}
    </button>
  );
}

/** Numbered "Add to Home Screen" steps for the browser in hand. */
export function IosInstallSteps({ browser }: { browser: IosBrowser }) {
  if (browser === "other") {
    return (
      <div className="space-y-3 text-sm text-gray-600">
        <p>
          This browser can&apos;t add apps to the Home Screen on iPhone. Open FinScope in <Strong>Safari</Strong>{" "}
          instead (Chrome and Edge work too).
        </p>
        <CopyLink />
      </div>
    );
  }
  const steps: ReactNode[] =
    browser === "safari26"
      ? [
          <>
            Tap <MoreGlyph /> next to the address bar (bottom of the screen).
          </>,
          <>
            Tap <ShareGlyph /> <Strong>Share</Strong>.
          </>,
          <>
            Tap <Strong>Add to Home Screen</Strong>. If you don&apos;t see it, tap <Strong>View More</Strong> or scroll
            down.
          </>,
          <>
            Keep <Strong>Open as Web App</Strong> on, then tap <Strong>Add</Strong>.
          </>,
        ]
      : browser === "safari"
        ? [
            <>
              Tap <ShareGlyph /> <Strong>Share</Strong> in the toolbar (bottom of the screen, or top on iPad).
            </>,
            <>
              Scroll down and tap <Strong>Add to Home Screen</Strong>.
            </>,
            <>
              Tap <Strong>Add</Strong>.
            </>,
          ]
        : [
            <>
              Tap <ShareGlyph /> <Strong>Share</Strong> in the address bar
              {browser === "edge" ? " (or in the ··· menu)" : ""}.
            </>,
            <>
              Tap <Strong>Add to Home Screen</Strong>. If you don&apos;t see it, tap <Strong>More</Strong> or scroll
              down.
            </>,
            <>
              Tap <Strong>Add</Strong>.
            </>,
          ];
  return (
    <div className="space-y-3">
      <ol className="space-y-2 text-sm text-gray-600">
        {steps.map((step, i) => (
          <li key={i} className="flex gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary-100 text-xs font-semibold text-primary-700">
              {i + 1}
            </span>
            <span className="leading-6">{step}</span>
          </li>
        ))}
      </ol>
      {browser !== "chrome" && browser !== "edge" && (
        // Brave on iPhone looks exactly like Safari to a web page, so it can land here.
        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
          <span>In Brave or Firefox? They can&apos;t install apps on iPhone. Open this in Safari:</span>
          <CopyLink small />
        </div>
      )}
    </div>
  );
}
