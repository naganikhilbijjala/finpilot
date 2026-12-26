import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Run daily by Vercel Cron (vercel.json): one small database query, so the
 * free Supabase project isn't paused for inactivity. Safe to leave public: it
 * uses the anon key, which can't read this table's rows, and returns no data.
 */
export async function GET() {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false },
  });
  const { error } = await supabase.from("custom_stocks").select("symbol").limit(1);
  if (error) {
    console.error("Keep-alive query failed:", error.message);
    return NextResponse.json({ ok: false }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}
