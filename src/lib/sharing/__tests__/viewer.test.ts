import { beforeEach, describe, expect, it, vi } from "vitest";

// The real modules need a Next request and Supabase; these stand in for them.
const state = {
  cookie: undefined as string | undefined,
  user: null as { id: string; email: string } | null,
  /** owner id -> emails they share with */
  grants: new Map<string, string[]>(),
};

vi.mock("server-only", () => ({}));
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T>(fn: T) => fn }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (state.cookie ? { value: state.cookie } : undefined) }),
}));
vi.mock("@/lib/supabase/server", () => ({ getCurrentUser: async () => state.user }));
vi.mock("../store", () => ({
  findShare: async (owner: string, viewer: string) =>
    state.grants.get(owner)?.includes(viewer.toLowerCase())
      ? { userId: owner, email: `${owner}@example.com`, sharedAt: "2026-12-22" }
      : null,
}));

const { getViewingAs } = await import("../viewer");

const ADMIN = { id: "00000000-0000-4000-8000-000000000001", email: "admin@example.com" };
const FRIEND = { id: "00000000-0000-4000-8000-000000000002", email: "friend@example.com" };
const OTHER = { id: "00000000-0000-4000-8000-000000000003", email: "other@example.com" };

describe("getViewingAs", () => {
  beforeEach(() => {
    state.cookie = undefined;
    state.user = ADMIN;
    state.grants = new Map([[FRIEND.id, [ADMIN.email]]]);
  });

  it("lets someone view a portfolio shared with their email", async () => {
    state.cookie = FRIEND.id;
    expect((await getViewingAs())?.userId).toBe(FRIEND.id);
  });

  it("works both ways once each person shares", async () => {
    state.grants.set(ADMIN.id, [FRIEND.email]);
    state.user = FRIEND;
    state.cookie = ADMIN.id;
    expect((await getViewingAs())?.userId).toBe(ADMIN.id);
  });

  it("ends as soon as the person stops sharing", async () => {
    state.cookie = FRIEND.id;
    state.grants.clear();
    expect(await getViewingAs()).toBeNull();
  });

  it("refuses portfolios that aren't shared", async () => {
    state.cookie = OTHER.id;
    expect(await getViewingAs()).toBeNull();
  });

  it("gives someone it isn't shared with nothing, even with the cookie set", async () => {
    state.user = OTHER;
    state.cookie = FRIEND.id;
    expect(await getViewingAs()).toBeNull();
  });

  it("gives nothing when signed out, for your own id, or for a malformed cookie", async () => {
    state.cookie = FRIEND.id;
    state.user = null;
    expect(await getViewingAs()).toBeNull();

    state.user = ADMIN;
    state.cookie = ADMIN.id;
    state.grants.set(ADMIN.id, [ADMIN.email]);
    expect(await getViewingAs()).toBeNull();

    state.cookie = "not-a-uuid";
    expect(await getViewingAs()).toBeNull();
  });
});
