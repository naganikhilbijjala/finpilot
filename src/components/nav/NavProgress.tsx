"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** Internal link that leads to a different page (not a #jump or a new tab). */
function isPageLink(e: MouseEvent): boolean {
  // Checked in the capture phase, before Next's <Link> takes over the click.
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
  const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
  if (!a || a.target === "_blank" || a.hasAttribute("download")) return false;
  const url = new URL(a.href, window.location.href);
  if (url.origin !== window.location.origin) return false;
  return url.pathname !== window.location.pathname || url.search !== window.location.search;
}

/**
 * A thin bar across the top that starts the moment an internal link is
 * clicked and finishes when the new page is on screen, so every click is felt.
 */
export function NavProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [width, setWidth] = useState(0);
  const [visible, setVisible] = useState(false);
  const timer = useRef<number | null>(null);

  const stop = () => {
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = null;
  };

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!isPageLink(e)) return;
      stop();
      setVisible(true);
      setWidth(12);
      // Creep toward 90% while waiting; the last stretch happens on arrival.
      timer.current = window.setInterval(() => setWidth((w) => w + (90 - w) * 0.08), 120);
    };
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      stop();
    };
  }, []);

  // The page changed: complete and fade out.
  useEffect(() => {
    if (timer.current === null) return;
    stop();
    setWidth(100);
    const t = window.setTimeout(() => {
      setVisible(false);
      setWidth(0);
    }, 250);
    return () => window.clearTimeout(t);
  }, [pathname, search]);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-x-0 top-0 z-[60] h-0.5 transition-opacity duration-300 ${visible ? "opacity-100" : "opacity-0"}`}
    >
      <div
        className="h-full bg-primary-500 shadow-[0_0_8px_rgb(99_102_241/0.7)] transition-[width] duration-200 ease-out"
        style={{ width: `${width}%` }}
      />
    </div>
  );
}
