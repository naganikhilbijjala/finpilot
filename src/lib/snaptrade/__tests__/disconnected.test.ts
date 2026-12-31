import { describe, expect, it } from "vitest";
import { disconnectedBrokerages } from "../disconnected";
import type { AccountSnapshot } from "../types";

const acct = (name: string, institution: string, disconnected: boolean, holdingsSyncedAt: string | null) =>
  ({ account: { name, institution, disconnected, holdingsSyncedAt }, positions: [] }) as unknown as AccountSnapshot;

describe("disconnectedBrokerages", () => {
  it("groups a brokerage's accounts and keeps the oldest sync", () => {
    expect(
      disconnectedBrokerages([
        acct("Roth", "Fidelity", true, "2026-12-21T15:06:10Z"),
        acct("Savings", "Fidelity", true, "2026-12-20T15:06:10Z"),
        acct("Individual", "Robinhood", false, "2026-12-26T06:14:09Z"),
      ])
    ).toEqual([{ institution: "Fidelity", accountNames: ["Roth", "Savings"], syncedAt: "2026-12-20T15:06:10Z" }]);
  });

  it("is empty when everything is connected", () => {
    expect(disconnectedBrokerages([acct("Individual", "Robinhood", false, null)])).toEqual([]);
  });
});
