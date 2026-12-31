"use client";

import { useEffect, useState } from "react";

const format = (iso: string, timeZone?: string) =>
  new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
    timeZoneName: timeZone ? "short" : undefined,
  });

/**
 * A time in the reader's own time zone. The server runs in UTC, so it renders
 * US Eastern (labeled) and the browser swaps in local time once it loads.
 */
export function LocalTime({ iso }: { iso: string }) {
  const [text, setText] = useState(() => format(iso, "America/New_York"));
  useEffect(() => setText(format(iso)), [iso]);
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {text}
    </time>
  );
}
