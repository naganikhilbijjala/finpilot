import Link from "next/link";
import { pct } from "@/components/investors/format";
import { Card } from "@/components/ui/Card";
import { AlertIcon, InfoIcon, ShieldIcon } from "@/components/ui/Icons";
import { Notice } from "@/components/ui/Notice";
import { concentrationCheck, type ConcentrationWarning } from "@/lib/checkup/concentration";
import { loadBreakdowns } from "@/lib/exposure/breakdown";
import type { LoadedExposure } from "@/lib/exposure/load";

/** Percent values here are already 0-100. */
const p = (v: number) => pct(v / 100, v < 10 ? 1 : 0);

function Message({ w }: { w: ConcentrationWarning }) {
  switch (w.kind) {
    case "company": {
      const label = w.ticker ?? w.name;
      const via = w.viaFunds.filter((f) => f.pct >= 0.1);
      return (
        <>
          <span className="font-semibold">{label} is {p(w.pct)} of your money.</span>{" "}
          {w.directPct > 0 && `${p(w.directPct)} held directly`}
          {w.directPct > 0 && via.length > 0 && ", plus "}
          {via.length > 0 && `${via.map((f) => `${p(f.pct)} through ${f.fund}`).join(", ")}`}. If it fell by half, your
          portfolio would drop about {p(w.pct / 2)} from that alone.
        </>
      );
    }
    case "top5":
      return (
        <>
          <span className="font-semibold">Your 5 largest companies are {p(w.pct)} of your money</span> (
          {w.names.join(", ")}). A bad stretch for a few big names would move your whole portfolio.
        </>
      );
    case "sector":
      return (
        <>
          <span className="font-semibold">{w.sector} is {p(w.pct)} of your money</span>
          {w.top.length > 0 && <> (mostly {w.top.join(", ")})</>}. One industry&apos;s slump would hit most of what you
          own at once.
        </>
      );
    case "overlap":
      return (
        <>
          <span className="font-semibold">
            {w.a} and {w.b} overlap {p(w.pct)}.
          </span>{" "}
          That much of their money is in the same companies, so holding both spreads your risk less than it looks.
        </>
      );
  }
}

/** Plain warnings about risk concentrated in a few companies, one sector, or overlapping funds. */
export async function ConcentrationCard({ exposure }: { exposure: Promise<LoadedExposure> }) {
  let data;
  try {
    data = await exposure;
  } catch (err) {
    console.error("Concentration check failed:", err instanceof Error ? err.message : err);
    return <Notice tone="warning">The concentration check isn&apos;t available right now. Reload in a minute.</Notice>;
  }
  const breakdowns = await loadBreakdowns(data.exposure).catch(() => null);
  const check = concentrationCheck(data.exposure, breakdowns);

  return (
    <Card
      title="Concentration"
      subtitle="Counting what your ETFs and mutual funds hold, not just what you bought directly."
      action={
        <Link href="/exposure" className="text-sm font-medium text-primary-700 hover:text-primary-800">
          See full exposure
        </Link>
      }
    >
      {check.warnings.length === 0 ? (
        <div className="flex items-start gap-3 text-sm text-gray-700">
          <ShieldIcon className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          <p>
            <span className="font-semibold text-emerald-700">No concentration warnings.</span>
            {check.largest && ` Your largest company is ${check.largest.name} at ${p(check.largest.pct)} of your money.`}
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {check.warnings.map((w, i) => {
            const Icon = w.severity === "info" ? InfoIcon : AlertIcon;
            const tone =
              w.severity === "high"
                ? "border-rose-200 bg-rose-50 text-rose-900"
                : w.severity === "medium"
                  ? "border-amber-200 bg-amber-50 text-amber-900"
                  : "border-gray-200 bg-gray-50 text-gray-800";
            return (
              <li key={i} className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${tone}`}>
                <Icon className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  <Message w={w} />
                </p>
              </li>
            );
          })}
        </ul>
      )}
      {breakdowns === null && (
        <p className="mt-3 text-xs text-gray-500">Sector breakdown wasn&apos;t available, so sectors weren&apos;t checked.</p>
      )}
    </Card>
  );
}
