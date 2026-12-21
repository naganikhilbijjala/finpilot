import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ManagerReport } from "./report";

/** Bump when ManagerReport changes shape: older rows are then rebuilt, not served. */
export const REPORT_VERSION = 3;
/** Prices move daily and 13Fs quarterly; a report this old is shown but rebuilt. */
export const REPORT_FRESH_MS = 12 * 60 * 60 * 1000;

export const isFresh = (report: ManagerReport, now = Date.now()) => now - Date.parse(report.builtAt) < REPORT_FRESH_MS;

/**
 * Stored reports by CIK. Empty (never throws) when the table or the service key
 * is missing, so the page still works by building reports from SEC filings.
 */
export async function readStoredReports(ciks: number[]): Promise<Map<number, ManagerReport>> {
  const out = new Map<number, ManagerReport>();
  if (ciks.length === 0) return out;
  try {
    const { data, error } = await createAdminClient()
      .from("investor_reports")
      .select("cik, report")
      .eq("version", REPORT_VERSION)
      .in("cik", ciks);
    if (error) throw error;
    for (const row of data ?? []) out.set(Number(row.cik), row.report as ManagerReport);
  } catch (err) {
    console.error("Couldn't read stored investor reports (run migration 005_investor_reports.sql):", err);
  }
  return out;
}

export async function readStoredReport(cik: number): Promise<ManagerReport | null> {
  return (await readStoredReports([cik])).get(cik) ?? null;
}

/** Best effort: a failed write only means the next visit rebuilds. */
export async function storeReport(report: ManagerReport): Promise<void> {
  try {
    const { error } = await createAdminClient()
      .from("investor_reports")
      .upsert({ cik: report.cik, version: REPORT_VERSION, report, built_at: report.builtAt });
    if (error) throw error;
  } catch (err) {
    console.error(`Couldn't store investor report ${report.cik}:`, err);
  }
}
