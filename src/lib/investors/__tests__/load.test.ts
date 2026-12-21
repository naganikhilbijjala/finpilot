import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: <T>(fn: T) => fn }));
vi.mock("@/lib/exposure/load", () => ({}));
vi.mock("@/lib/market/history", () => ({}));

const secFetch = vi.fn();
vi.mock("@/lib/sec/client", () => ({ secFetch: (url: string) => secFetch(url) }));

const readStoredReport = vi.fn();
const storeReport = vi.fn();
vi.mock("../stored", async () => {
  const actual = await vi.importActual<typeof import("../stored")>("../stored");
  return { isFresh: actual.isFresh, readStoredReport: (cik: number) => readStoredReport(cik), storeReport: (r: ManagerReport) => storeReport(r) };
});

import { loadManagerReport, UnknownManagerError } from "../load";
import { MANAGERS } from "../managers";
import type { ManagerReport } from "../report";

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const report = (cik: number, builtAt: string) => ({ cik, builtAt }) as ManagerReport;

describe("loadManagerReport", () => {
  beforeEach(() => {
    secFetch.mockReset().mockRejectedValue(new Error("SEC unreachable"));
    readStoredReport.mockReset();
    storeReport.mockReset();
  });

  it("serves a fresh stored report without touching the SEC", async () => {
    const cik = MANAGERS[0].cik;
    const stored = report(cik, hoursAgo(1));
    readStoredReport.mockResolvedValue(stored);
    await expect(loadManagerReport(cik)).resolves.toBe(stored);
    expect(secFetch).not.toHaveBeenCalled();
  });

  it("serves an old stored report when the caller accepts stale", async () => {
    const cik = MANAGERS[1].cik;
    const stored = report(cik, hoursAgo(30));
    readStoredReport.mockResolvedValue(stored);
    await expect(loadManagerReport(cik, { acceptStale: true })).resolves.toBe(stored);
    expect(secFetch).not.toHaveBeenCalled();
  });

  it("rebuilds an old stored report, and stores nothing when the build fails", async () => {
    const cik = MANAGERS[2].cik;
    readStoredReport.mockResolvedValue(report(cik, hoursAgo(30)));
    await expect(loadManagerReport(cik)).rejects.toThrow("SEC unreachable");
    expect(secFetch).toHaveBeenCalled();
    expect(storeReport).not.toHaveBeenCalled();
  });

  it("builds when nothing is stored", async () => {
    const cik = MANAGERS[3].cik;
    readStoredReport.mockResolvedValue(null);
    await expect(loadManagerReport(cik)).rejects.toThrow("SEC unreachable");
    expect(secFetch.mock.calls[0][0]).toContain("data.sec.gov/submissions");
  });

  it("rejects managers that aren't on the list", async () => {
    await expect(loadManagerReport(42)).rejects.toBeInstanceOf(UnknownManagerError);
  });
});
