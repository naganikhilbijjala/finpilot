"use client";

import { useEffect, useState } from "react";
import { iosBrowser, isIosDevice, type IosBrowser } from "@/lib/pwa/iosInstall";

/** Chrome/Edge/Samsung on Android fire this when the app can be installed. Not in the DOM typings. */
export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export interface InstallState {
  /** Already running as the installed app. */
  installed: boolean;
  /** iPhone/iPad: which steps to show; null elsewhere. */
  ios: IosBrowser | null;
  /** Android/desktop Chrome: the one-tap install, once the browser offers it. */
  prompt: BeforeInstallPromptEvent | null;
  ready: boolean;
}

// The browser fires its install event once per page load; keep it for every component that asks.
type WithSaved = Window & { __finscopeInstall?: BeforeInstallPromptEvent | null };

export function useInstall(): InstallState & { clearPrompt: () => void } {
  const [state, setState] = useState<InstallState>({ installed: false, ios: null, prompt: null, ready: false });

  useEffect(() => {
    const nav = navigator as Navigator & { standalone?: boolean; brave?: unknown };
    const installed = window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true;
    const ios = isIosDevice(nav.userAgent, nav.platform, nav.maxTouchPoints)
      ? iosBrowser(nav.userAgent, !!nav.brave)
      : null;
    const saved = (window as WithSaved).__finscopeInstall ?? null;
    setState((s) => ({ ...s, installed, ios, prompt: saved, ready: true }));

    const onPrompt = (e: Event) => {
      e.preventDefault();
      (window as WithSaved).__finscopeInstall = e as BeforeInstallPromptEvent;
      setState((s) => ({ ...s, prompt: e as BeforeInstallPromptEvent }));
    };
    const onInstalled = () => {
      (window as WithSaved).__finscopeInstall = null;
      setState((s) => ({ ...s, installed: true, prompt: null }));
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const clearPrompt = () => {
    (window as WithSaved).__finscopeInstall = null;
    setState((s) => ({ ...s, prompt: null }));
  };
  return { ...state, clearPrompt };
}
