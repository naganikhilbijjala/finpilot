import Link from "next/link";
import React from "react";

type Tone = "neutral" | "positive" | "negative";

const TONE_TEXT: Record<Tone, string> = {
  neutral: "text-gray-500",
  positive: "text-emerald-600",
  negative: "text-rose-600",
};

export function StatCard({
  label,
  value,
  sub,
  tone = "neutral",
  icon,
  accent = false,
  href,
  hrefLabel,
  period,
  subTone,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: Tone;
  icon?: React.ReactNode;
  /** Highlighted card used for the headline figure. */
  accent?: boolean;
  /** Makes the card a link, e.g. to the section with the details ("#holdings"). */
  href?: string;
  /** Says where the link goes, for screen readers and the hover tooltip. */
  hrefLabel?: string;
  /** The time span the figure covers, shown as a small tag: "All time", "Right now". */
  period?: string;
  /** Colour of the sub line when it differs from the figure's (e.g. a different period). */
  subTone?: Tone;
}) {
  const Tag = href ? Link : "div";
  return (
    <Tag
      href={href as string}
      title={hrefLabel}
      aria-label={href && hrefLabel ? `${label}: ${value}. ${hrefLabel}` : undefined}
      className={`group relative block overflow-hidden rounded-2xl border p-5 shadow-card ${
        href
          ? "cursor-pointer transition duration-150 hover:-translate-y-0.5 hover:shadow-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 active:translate-y-0 active:scale-[0.98]"
          : ""
      } ${
        accent
          ? "border-transparent bg-gradient-to-br from-primary-600 to-primary-800 text-white"
          : "border-gray-200/80 bg-white"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-sm font-medium ${accent ? "text-primary-100" : "text-gray-500"}`}
        >
          {label}
          {period && (
            <span
              className={`ml-1.5 inline-block whitespace-nowrap rounded-md px-1.5 py-0.5 align-middle text-[10px] font-semibold uppercase tracking-wide ${
                accent ? "bg-white/15 text-primary-50" : "bg-gray-100 text-gray-500"
              }`}
            >
              {period}
            </span>
          )}
        </span>
        {icon && (
          <span
            className={`flex h-8 w-8 items-center justify-center rounded-lg ${
              accent ? "bg-[rgb(255_255_255/0.15)] text-white" : "bg-primary-50 text-primary-600"
            }`}
          >
            {icon}
          </span>
        )}
      </div>
      <div
        className={`num mt-2 break-words text-xl font-semibold tracking-tight sm:text-[1.75rem] ${
          accent ? "text-white" : tone === "neutral" ? "text-gray-900" : TONE_TEXT[tone]
        }`}
      >
        {value}
      </div>
      {sub && (
        <div
          className={`num mt-1 text-sm ${
            accent ? "text-primary-100" : TONE_TEXT[subTone ?? tone]
          }`}
        >
          {sub}
        </div>
      )}
      {href && (
        <span
          aria-hidden="true"
          className={`absolute bottom-4 right-4 text-sm opacity-0 transition-opacity group-hover:opacity-100 ${
            accent ? "text-white/80" : "text-primary-500"
          }`}
        >
          →
        </span>
      )}
    </Tag>
  );
}
