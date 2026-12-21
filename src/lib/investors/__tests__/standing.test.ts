import { describe, expect, it } from "vitest";
import { myStanding } from "../standing";

/** Daily-ish calendar: one point every `stepDays` from `start`. */
function calendar(start: string, n: number, stepDays = 7) {
  return Array.from({ length: n }, (_, i) =>
    new Date(Date.parse(`${start}T00:00:00Z`) + i * stepDays * 86_400_000).toISOString().slice(0, 10)
  );
}

describe("myStanding", () => {
  it("annualises full windows and skips ones longer than your history", () => {
    // ~3.5 years weekly; you grow 20%/yr, the S&P 10%/yr.
    const dates = calendar("2023-06-01", 183);
    const yrs = (d: string) => (Date.parse(d) - Date.parse(dates[0])) / (365.25 * 86_400_000);
    const t = dates.map((d) => 100 * 1.2 ** yrs(d));
    const bench = dates.map((d) => 50 * 1.1 ** yrs(d));
    const s = myStanding(dates, t, 0, bench)!;

    expect(s.windows.map((w) => w.years)).toEqual([1, 3]);
    for (const w of s.windows) {
      expect(w.cloneAnnual).toBeCloseTo(0.2, 2);
      expect(w.benchAnnual).toBeCloseTo(0.1, 2);
    }
    expect(s.since?.from).toBe("2023-06-01");
    expect(s.since?.annual).toBeCloseTo(0.2, 2);
    expect(s.asOf).toBe(dates.at(-1));
  });

  it("doesn't count days before your first funded day", () => {
    const dates = calendar("2024-01-01", 120);
    const first = 30; // funded ~7 months in, so under two years of history
    const t = dates.map((_, i) => (i < first ? null : 100 + i));
    const bench = dates.map((_, i) => 100 + i);
    const s = myStanding(dates, t, first, bench)!;
    expect(s.windows.map((w) => w.years)).toEqual([1]);
    expect(s.since?.from).toBe(dates[first]);
  });

  it("gives a plain total, not a yearly rate, for under a year", () => {
    const dates = calendar("2026-03-01", 30);
    const t = dates.map((_, i) => 100 + i);
    const bench = dates.map(() => 100);
    const s = myStanding(dates, t, 0, bench)!;
    expect(s.windows).toEqual([]);
    expect(s.since?.annual).toBeNull();
    expect(s.since?.total).toBeCloseTo(0.29, 5);
    expect(s.since?.bench).toBe(0);
  });

  it("returns nothing without history", () => {
    expect(myStanding([], [], null, [])).toBeNull();
    expect(myStanding(["2026-01-01", "2026-01-02"], [null, null], null, [1, 1])).toBeNull();
  });
});
