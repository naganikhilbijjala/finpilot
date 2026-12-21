import { NextResponse } from "next/server";
import { loadHeldTickers } from "@/lib/funds/owned";
import { getCurrentUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Your held tickers, for marking your funds on the fund track records page. */
export async function GET() {
  if (!(await getCurrentUser())) return NextResponse.json({ tickers: [] }, { status: 401 });
  return NextResponse.json({ tickers: await loadHeldTickers() });
}
