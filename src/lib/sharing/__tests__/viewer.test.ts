import { beforeEach, describe, expect, it, vi } from "vitest";

// The real modules need a Next request and Supabase; these stand in for them.
const state = {
  cookie: undefined as string | undefined,
  user: null as { id: string; email: string } | null,
  shares: new Map<string, { userId: string; email: string; sharedAt: string }>(),
};

vi.mock("server-only", () => ({}));
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T>(fn: T) => fn }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (state.cookie ? { value: state.cookie } : undefined) }),
}));
vi.mock("@/lib/supabase/server", () => ({ getCurrentUser: async () => state.user }));
vi.mock("../store", () => ({ getShare: async (id: string) => state.shares.get(id) ?? null }));

const { getViewingAs } = await import("../viewer");

const ADMIN = { id: "00000000-0000-4000-8000-000000000001", email: "admin@example.com" };
const FRIEND = { id: "00000000-0000-4000-8000-000000000002", email: "friend@example.com" };
const OTHER = { id: "00000000-0000-4000-8000-000000000003", email: "other@example.com" };

describe("getViewingAs", () => {
  beforeEach(() => {
    process.env.OWNER_EMAIL = ADMIN.email;
    state.cookie = undefined;
    state.user = ADMIN;
    state.shares = new Map([[FRIEND.id, { userId: FRIEND.id, email: FRIEND.email, sharedAt: "2026-12-22" }]]);
  });

  it("lets the admin view a portfolio that is shared", async () => {
    state.cookie = FRIEND.id;
    expect((await getViewingAs())?.email).toBe(FRIEND.email);
  });

  it("ends as soon as the person stops sharing", async () => {
    state.cookie = FRIEND.id;
    state.shares.clear();
    expect(await getViewingAs()).toBeNull();
  });

  it("refuses portfolios that aren't shared", async () => {
    state.cookie = OTHER.id;
    expect(await getViewingAs()).toBeNull();
  });

  it("gives a non-admin nothing, even with the cookie set", async () => {
    state.user = OTHER;
    state.cookie = FRIEND.id;
    expect(await getViewingAs()).toBeNull();
  });

  it("gives nothing when signed out, when the admin isn't configured, or for a malformed cookie", async () => {
    state.cookie = FRIEND.id;
    state.user = null;
    expect(await getViewingAs()).toBeNull();

    state.user = ADMIN;
    delete process.env.OWNER_EMAIL;
    expect(await getViewingAs()).toBeNull();

    process.env.OWNER_EMAIL = ADMIN.email;
    state.cookie = "not-a-uuid";
    expect(await getViewingAs()).toBeNull();
  });
});
