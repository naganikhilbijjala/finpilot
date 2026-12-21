import "server-only";
import { resolvePageView } from "@/lib/groups/views";
import { loadPerformance } from "@/lib/returns/loadPerformance";
import { myStanding, type MyStanding } from "./standing";

/** Your "investments" accounts (the same set as the Performance page's default view). */
export async function loadMyStanding(): Promise<MyStanding | null> {
  const { include } = await resolvePageView("investments", "investments");
  const data = await loadPerformance(include);
  const total = data.accounts[0];
  const spy = data.benchmarks.find((b) => b.key === "SPY");
  if (!total || !spy) return null;
  return myStanding(data.dates, total.t, total.firstIdx, spy.b);
}
