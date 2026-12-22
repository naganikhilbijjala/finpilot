import { NextResponse } from "next/server";
import { SP500_TR, yearToDate } from "@/lib/funds/ytd";
import { fetchPriceHistories } from "@/lib/market/history";
import { getCurrentUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_TICKERS = 60;
const TICKER = /^[A-Z][A-Z0-9.\-]{0,9}$/;
const easternDate = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });

/**
 * Each fund's return so far this calendar year, from daily adjusted closes
 * (cached for hours), plus the S&P 500's. The table asks for the rows it shows.
 */
export async function GET(request: Request) {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "You must be logged in" }, { status: 401 });

  const tickers = [
    ...new Set(
      (new URL(request.url).searchParams.get("tickers") ?? "")
        .split(",")
        .map((t) => t.trim().toUpperCase())
        .filter((t) => TICKER.test(t)),
    ),
  ].slice(0, MAX_TICKERS);

  const today = easternDate();
  const year = Number(today.slice(0, 4));
  // Two weeks before the year starts, so the last close of December is always included.
  const { histories } = await fetchPriceHistories([SP500_TR, ...tickers], `${year - 1}-12-15`, 6);

  const returns: Record<string, number> = {};
  let through: string | null = null;
  for (const t of tickers) {
    const ytd = histories.get(t) ? yearToDate(histories.get(t)!.points, year) : null;
    if (ytd) returns[t] = Math.round(ytd.value * 10000) / 10000;
  }
  const sp = histories.get(SP500_TR) ? yearToDate(histories.get(SP500_TR)!.points, year) : null;
  if (sp) through = sp.through;

  return NextResponse.json(
    { year, through, sp500: sp ? Math.round(sp.value * 10000) / 10000 : null, returns },
    { headers: { "Cache-Control": "private, max-age=1800" } },
  );
}
