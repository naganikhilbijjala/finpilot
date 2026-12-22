import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
// React's per-request cache isn't active outside a server render; run the function each time.
vi.mock("react", () => ({ cache: <T>(fn: T) => fn }));

let user: { id: string; email: string } | null = null;
vi.mock("@/lib/supabase/server", () => ({ getCurrentUser: async () => user }));

let viewingAs: { userId: string; email: string; sharedAt: string } | null = null;
vi.mock("@/lib/sharing/viewer", () => ({ getViewingAs: async () => viewingAs }));

let ownerAccountEmail: string | null = null;
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    auth: { admin: { getUserById: async () => ({ data: { user: { email: ownerAccountEmail } }, error: null }) } },
  }),
}));

const readSavedKey = vi.fn();
vi.mock("../credentials", async () => {
  const actual = await vi.importActual<typeof import("../credentials")>("../credentials");
  return { MissingTableError: actual.MissingTableError, readSavedKey: (id: string) => readSavedKey(id) };
});

import { checkBrokerage, getBrokerageAccess } from "../access";
import { MissingTableError } from "../credentials";

const savedKey = {
  key: { clientId: "friend-client", consumerKey: "friend-secret" },
  hint: "ient",
  updatedAt: "2026-12-01T00:00:00Z",
};

describe("brokerage access", () => {
  beforeEach(() => {
    readSavedKey.mockReset();
    viewingAs = null;
    ownerAccountEmail = "friend@example.com";
    process.env.OWNER_EMAIL = "owner@example.com";
    process.env.SNAPTRADE_CLIENT_ID = "owner-client";
    process.env.SNAPTRADE_CONSUMER_KEY = "owner-secret";
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("is signed out without a user", async () => {
    user = null;
    expect(await getBrokerageAccess()).toEqual({ state: "signed-out" });
    expect((await checkBrokerage()).ok).toBe(false);
  });

  it("uses a friend's own saved key, looked up by their session's user id", async () => {
    user = { id: "friend-id", email: "friend@example.com" };
    readSavedKey.mockResolvedValue(savedKey);
    const access = await getBrokerageAccess();
    expect(readSavedKey).toHaveBeenCalledWith("friend-id");
    expect(access).toMatchObject({ state: "connected", userId: "friend-id", source: "saved", key: savedKey.key });
  });

  it("never gives the server key to anyone but the owner", async () => {
    user = { id: "friend-id", email: "friend@example.com" };
    readSavedKey.mockResolvedValue(null);
    expect(await getBrokerageAccess()).toEqual({ state: "not-connected", userId: "friend-id" });
    expect(await checkBrokerage()).toMatchObject({ ok: false, status: 403 });
  });

  it("falls back to the server key for the owner until they save one", async () => {
    user = { id: "owner-id", email: "Owner@Example.com" };
    readSavedKey.mockResolvedValue(null);
    expect(await getBrokerageAccess()).toMatchObject({
      state: "connected",
      source: "server",
      key: { clientId: "owner-client", consumerKey: "owner-secret" },
    });
  });

  it("prefers the owner's saved key over the server key", async () => {
    user = { id: "owner-id", email: "owner@example.com" };
    readSavedKey.mockResolvedValue(savedKey);
    expect(await getBrokerageAccess()).toMatchObject({ source: "saved" });
  });

  it("keeps the owner working before the migration has run", async () => {
    user = { id: "owner-id", email: "owner@example.com" };
    readSavedKey.mockRejectedValue(new MissingTableError());
    expect(await getBrokerageAccess()).toMatchObject({ state: "connected", source: "server" });
  });

  it("reports a key that can't be decrypted instead of using another", async () => {
    user = { id: "owner-id", email: "owner@example.com" };
    readSavedKey.mockRejectedValue(new Error("Unsupported state or unable to authenticate data"));
    const access = await getBrokerageAccess();
    expect(access.state).toBe("unreadable");
    expect(await checkBrokerage()).toMatchObject({ ok: false, status: 403 });
  });

  it("uses the sharer's key while the admin views a shared portfolio", async () => {
    user = { id: "owner-id", email: "owner@example.com" };
    viewingAs = { userId: "friend-id", email: "friend@example.com", sharedAt: "2026-12-22" };
    readSavedKey.mockResolvedValue(savedKey);
    const access = await getBrokerageAccess();
    expect(readSavedKey).toHaveBeenCalledWith("friend-id");
    expect(access).toMatchObject({ state: "connected", userId: "friend-id", key: savedKey.key, hint: null });
  });

  it("never gives the server key through a share of anyone but the owner", async () => {
    user = { id: "owner-id", email: "owner@example.com" };
    viewingAs = { userId: "friend-id", email: "friend@example.com", sharedAt: "2026-12-22" };
    readSavedKey.mockResolvedValue(null);
    expect(await getBrokerageAccess()).toMatchObject({ state: "not-connected", userId: "friend-id" });
  });

  it("uses the server key when the app owner shares and has no saved key", async () => {
    user = { id: "friend-id", email: "friend@example.com" };
    viewingAs = { userId: "owner-id", email: "owner@example.com", sharedAt: "2026-12-22" };
    ownerAccountEmail = "owner@example.com";
    readSavedKey.mockResolvedValue(null);
    expect(await getBrokerageAccess()).toMatchObject({ state: "connected", userId: "owner-id", source: "server" });
  });
});
