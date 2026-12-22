"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Card links jump to sections ("#holdings"). Next updates the URL without a
 * hashchange event and may arrive before a slow section has streamed in, so
 * this waits for the target, scrolls to it and outlines it for a moment.
 */
function flashWhenReady(id: string) {
  let tries = 0;
  const timer = window.setInterval(() => {
    const el = document.getElementById(id);
    if (el || ++tries > 60) window.clearInterval(timer);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    el.classList.remove("jump-flash");
    void el.offsetWidth; // restart the animation on repeat clicks
    el.classList.add("jump-flash");
  }, 100);
}

export function JumpHighlighter() {
  const pathname = usePathname();

  // Arriving from another page with a #section.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id) flashWhenReady(id);
  }, [pathname]);

  // Same-page jumps.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href*='#']") as HTMLAnchorElement | null;
      if (!a || a.target || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const url = new URL(a.href, window.location.href);
      if (url.pathname !== window.location.pathname || !url.hash) return;
      flashWhenReady(decodeURIComponent(url.hash.slice(1)));
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  return null;
}
