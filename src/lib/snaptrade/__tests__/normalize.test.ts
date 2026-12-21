import { describe, expect, it } from "vitest";
import type { AccountPosition, BrokerageAuthorization, InvestmentAccount } from "snaptrade-typescript-sdk";
import {
  institutionNames,
  isInvestmentAccount,
  maskAccountNumber,
  normalizeInvestmentAccount,
  normalizePosition,
  normalizePositions,
} from "../normalize";

// Mirrors the real AccountPosition shape: numeric fields are strings.
const position = (over: Record<string, unknown> = {}): AccountPosition =>
  ({
    instrument: {
      kind: "stock",
      id: "i1",
      symbol: "AAPL",
      raw_symbol: "AAPL",
      description: "Apple Inc",
      currency: "USD",
    },
    units: "10",
    price: "200",
    cost_basis: "150",
    currency: "USD",
    ...over,
  }) as unknown as AccountPosition;

describe("normalizePosition", () => {
  it("parses string numbers and computes value and unrealized P&L", () => {
    const p = normalizePosition(position())!;
    expect(p.ticker).toBe("AAPL");
    expect(p.description).toBe("Apple Inc");
    expect(p.units).toBe(10);
    expect(p.averageCost).toBe(150);
    expect(p.marketValue).toBe(2000);
    expect(p.unrealizedPnl).toBe(500);
    expect(p.unrealizedPct).toBeCloseTo(33.3333, 3);
    expect(p.currency).toBe("USD");
  });

  it("returns null P&L, not zero, when cost is unknown", () => {
    const p = normalizePosition(position({ cost_basis: null }))!;
    expect(p.unrealizedPnl).toBeNull();
    expect(p.unrealizedPct).toBeNull();
    expect(p.marketValue).toBe(2000);
  });

  it("returns null value when price is unknown or not numeric", () => {
    expect(normalizePosition(position({ price: null }))!.marketValue).toBeNull();
    expect(normalizePosition(position({ price: "n/a" }))!.marketValue).toBeNull();
  });

  it("handles fractional units", () => {
    expect(normalizePosition(position({ units: "0.5" }))!.marketValue).toBe(100);
  });

  it("keeps short positions negative", () => {
    expect(normalizePosition(position({ units: "-2" }))!.marketValue).toBe(-400);
  });

  it("does not guess option value or P&L (unknown contract multiplier)", () => {
    const p = normalizePosition(
      position({
        instrument: { kind: "option", id: "o1", symbol: "AAPL250117C00150000" },
      })
    )!;
    expect(p.ticker).toBe("AAPL250117C00150000");
    expect(p.marketValue).toBeNull();
    expect(p.unrealizedPnl).toBeNull();
  });

  it("drops rows without a ticker or with zero/missing units", () => {
    expect(normalizePosition(position({ instrument: { kind: "stock" } }))).toBeNull();
    expect(normalizePosition(position({ units: "0" }))).toBeNull();
    expect(normalizePosition(position({ units: null }))).toBeNull();
  });
});

describe("normalizePositions", () => {
  it("tolerates null and sorts by market value", () => {
    expect(normalizePositions(null)).toEqual([]);
    const small = position({ units: "1" });
    const big = position({
      units: "100",
      instrument: { kind: "stock", id: "i2", symbol: "MSFT" },
    });
    expect(normalizePositions([small, big]).map((p) => p.ticker)).toEqual([
      "MSFT",
      "AAPL",
    ]);
  });
});

describe("normalizeInvestmentAccount", () => {
  const account = {
    kind: "investment",
    id: "a1",
    connection_id: "c1",
    display_name: null,
    masked_account_number: "****6789",
    net_value: { amount: 1234.5, currency: "USD" },
    sync_status: { positions: "2026-12-20T10:00:00Z", transactions: { initial_sync_completed: false } },
    is_paper: false,
  } as unknown as InvestmentAccount;

  it("masks the account number and falls back to the institution's name", () => {
    const a = normalizeInvestmentAccount(account, "Fidelity");
    expect(a.name).toBe("Fidelity");
    expect(a.institution).toBe("Fidelity");
    expect(a.maskedNumber).toBe("••••6789");
  });

  it("takes total from the account and cash from balances", () => {
    const a = normalizeInvestmentAccount(account, "Fidelity", [{ cash: 50 }] as never);
    expect(a.totalValue).toBe(1234.5);
    expect(a.currency).toBe("USD");
    expect(a.cash).toBe(50);
    expect(a.holdingsSyncedAt).toBe("2026-12-20T10:00:00Z");
    expect(a.initialSyncCompleted).toBe(false);
  });

  it("leaves cash null when balances are unavailable", () => {
    expect(normalizeInvestmentAccount(account, "Fidelity", null).cash).toBeNull();
  });

  it("prefers the account's own name", () => {
    expect(normalizeInvestmentAccount({ ...account, display_name: " Roth IRA " }, "Fidelity").name).toBe("Roth IRA");
  });
});

describe("institutionNames / isInvestmentAccount", () => {
  it("names connections by brokerage, skipping ones without a name", () => {
    const names = institutionNames([
      { id: "c1", brokerage: { display_name: "Robinhood", name: "ROBINHOOD" } },
      { id: "c2", brokerage: { name: "Fidelity" } },
      { id: "c3", brokerage: {} },
    ] as BrokerageAuthorization[]);
    expect([...names]).toEqual([
      ["c1", "Robinhood"],
      ["c2", "Fidelity"],
    ]);
  });

  it("keeps investment accounts only", () => {
    expect(isInvestmentAccount({ kind: "investment" } as never)).toBe(true);
    expect(isInvestmentAccount({ kind: "deposit" } as never)).toBe(false);
  });
});

describe("maskAccountNumber", () => {
  it("handles empty input", () => {
    expect(maskAccountNumber(undefined)).toBe("••••");
  });
});
