import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const listAccounts = vi.fn();
const getAllAccountPositions = vi.fn();
const getUserAccountBalance = vi.fn();
// The signed-in user, as the access check would report them.
let currentUser = "user-1";
let disabledInstitution: string | null = null;
vi.mock("../access", () => ({
  requireBrokerage: async () => ({
    userId: currentUser,
    client: {
      // listAllUserAccounts wraps the accounts in `results`.
      accountInformation: {
        listAllUserAccounts: async () => ({ data: { results: (await listAccounts()).data } }),
        getAllAccountPositions,
        getUserAccountBalance,
      },
      connections: {
        listBrokerageAuthorizations: async () => ({
          data: ["Fidelity", "Robinhood", "Schwab"].map((n) => ({
            id: `conn-${n}`,
            brokerage: { display_name: n },
            disabled: n === disabledInstitution,
          })),
        }),
      },
    },
  }),
}));

import { clearSnapshotCache, fetchSnapshot } from "../snapshot";

// The listAllUserAccounts shape: the institution comes from the account's connection.
const acct = (id: string, institution: string) => ({
  kind: "investment",
  id,
  connection_id: `conn-${institution}`,
  display_name: null,
  masked_account_number: "****2222",
  net_value: { amount: 1, currency: "USD" },
  sync_status: {},
  is_paper: false,
});

const positions = {
  data: {
    results: [
      {
        instrument: { kind: "etf", id: "v", symbol: "VOO" },
        units: "2",
        price: "10",
        cost_basis: "5",
        currency: "USD",
      },
    ],
  },
};

const sdkError = (status = 410) =>
  new Error(
    `Request failed with status code ${status} RESPONSE HEADERS: { "server": "do-not-leak" }`
  );

describe("fetchSnapshot", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    clearSnapshotCache();
    currentUser = "user-1";
    disabledInstitution = null;
  });

  it("marks accounts whose brokerage connection is disabled", async () => {
    disabledInstitution = "Fidelity";
    listAccounts.mockResolvedValue({ data: [acct("a", "Fidelity"), acct("b", "Robinhood")] });
    getAllAccountPositions.mockResolvedValue(positions);
    getUserAccountBalance.mockResolvedValue({ data: [] });

    const snap = await fetchSnapshot();
    expect(snap.accounts.map((a) => [a.account.id, a.account.disconnected])).toEqual([
      ["a", true],
      ["b", false],
    ]);
  });

  it("reports a failing account without hiding the others", async () => {
    listAccounts.mockResolvedValue({
      data: [acct("a", "Fidelity"), acct("b", "Robinhood")],
    });
    getAllAccountPositions.mockImplementation(async ({ accountId }) => {
      if (accountId === "b") throw sdkError();
      return positions;
    });
    getUserAccountBalance.mockResolvedValue({ data: [{ cash: 7 }] });

    const result = await fetchSnapshot();
    expect(result.accounts).toHaveLength(1);
    expect(result.accounts[0].positions[0].ticker).toBe("VOO");
    expect(result.accounts[0].account.cash).toBe(7);
    expect(result.failures).toEqual([
      {
        accountId: "b",
        accountName: "Robinhood",
        message: "SnapTrade returned HTTP 410",
      },
    ]);
    const json = JSON.stringify(result);
    expect(json).not.toContain("do-not-leak");
    expect(json).not.toContain("000011112222");
  });

  it("still shows positions when only the balance call fails", async () => {
    listAccounts.mockResolvedValue({ data: [acct("a", "Fidelity")] });
    getAllAccountPositions.mockResolvedValue(positions);
    getUserAccountBalance.mockRejectedValue(sdkError());

    const result = await fetchSnapshot();
    expect(result.failures).toEqual([]);
    expect(result.accounts[0].account.cash).toBeNull();
    expect(result.accounts[0].positions).toHaveLength(1);
  });

  it("serves a second call from cache instead of re-hitting SnapTrade", async () => {
    listAccounts.mockResolvedValue({ data: [acct("a", "Fidelity")] });
    getAllAccountPositions.mockResolvedValue(positions);
    getUserAccountBalance.mockResolvedValue({ data: [{ cash: 7 }] });

    const first = await fetchSnapshot();
    const second = await fetchSnapshot();
    expect(second).toBe(first);
    expect(listAccounts).toHaveBeenCalledTimes(1);
  });

  it("throws when the account list cannot be fetched", async () => {
    listAccounts.mockRejectedValue(new Error("down"));
    await expect(fetchSnapshot()).rejects.toThrow("down");
  });

  it("shares one fetch between concurrent callers", async () => {
    listAccounts.mockResolvedValue({ data: [acct("a", "Fidelity"), acct("b", "Robinhood")] });
    getAllAccountPositions.mockResolvedValue(positions);
    getUserAccountBalance.mockResolvedValue({ data: [{ cash: 7 }] });

    const results = await Promise.all(Array.from({ length: 6 }, () => fetchSnapshot()));
    expect(new Set(results).size).toBe(1);
    expect(listAccounts).toHaveBeenCalledTimes(1);
    expect(getAllAccountPositions).toHaveBeenCalledTimes(2);
  });

  it("retries an account once when rate limited", async () => {
    listAccounts.mockResolvedValue({ data: [acct("a", "Fidelity")] });
    getAllAccountPositions.mockRejectedValueOnce(sdkError(429)).mockResolvedValue(positions);
    getUserAccountBalance.mockResolvedValue({ data: [{ cash: 7 }] });

    const result = await fetchSnapshot();
    expect(result.failures).toEqual([]);
    expect(result.accounts[0].positions).toHaveLength(1);
    expect(getAllAccountPositions).toHaveBeenCalledTimes(2);
  });

  it("refetches a partial result sooner than a complete one", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      listAccounts.mockResolvedValue({ data: [acct("a", "Fidelity")] });
      getAllAccountPositions.mockRejectedValue(sdkError(410));
      getUserAccountBalance.mockResolvedValue({ data: [] });

      expect((await fetchSnapshot()).failures).toHaveLength(1);
      vi.setSystemTime(Date.now() + 11_000);
      getAllAccountPositions.mockResolvedValue(positions);
      expect((await fetchSnapshot()).failures).toHaveLength(0);
      expect(listAccounts).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps each user's accounts apart", async () => {
    listAccounts.mockResolvedValueOnce({ data: [acct("a", "Fidelity")] });
    listAccounts.mockResolvedValueOnce({ data: [acct("z", "Schwab")] });
    getAllAccountPositions.mockResolvedValue(positions);
    getUserAccountBalance.mockResolvedValue({ data: [] });

    const first = await fetchSnapshot();
    currentUser = "user-2";
    const second = await fetchSnapshot();

    expect(first.accounts.map((a) => a.account.id)).toEqual(["a"]);
    expect(second.accounts.map((a) => a.account.id)).toEqual(["z"]);
    expect(listAccounts).toHaveBeenCalledTimes(2);
  });

  it("lists investment accounts only, named by their connection", async () => {
    listAccounts.mockResolvedValue({
      data: [acct("a", "Robinhood"), { ...acct("bank", "Fidelity"), kind: "deposit" }],
    });
    getAllAccountPositions.mockResolvedValue(positions);
    getUserAccountBalance.mockResolvedValue({ data: [] });

    const snap = await fetchSnapshot();
    expect(snap.accounts.map((a) => [a.account.id, a.account.institution])).toEqual([["a", "Robinhood"]]);
    expect(getAllAccountPositions).toHaveBeenCalledTimes(1);
  });
});
