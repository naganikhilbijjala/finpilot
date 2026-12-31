import { describe, expect, it, vi } from "vitest";
import { verifiedUser } from "../user";

const client = (getClaims: () => Promise<unknown>) => ({ auth: { getClaims } }) as never;

describe("verifiedUser", () => {
  it("returns the id and email from verified claims", async () => {
    const c = client(async () => ({ data: { claims: { sub: "u1", email: "a@example.com" } }, error: null }));
    expect(await verifiedUser(c)).toEqual({ id: "u1", email: "a@example.com" });
  });

  it("is signed out with no session, a rejected token, or no user id", async () => {
    expect(await verifiedUser(client(async () => ({ data: null, error: null })))).toBeNull();
    expect(await verifiedUser(client(async () => ({ data: null, error: new Error("Invalid JWT signature") })))).toBeNull();
    expect(await verifiedUser(client(async () => ({ data: { claims: { role: "anon" } }, error: null })))).toBeNull();
  });

  it("is signed out, not a crash, when verification throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await verifiedUser(client(async () => Promise.reject(new Error("JWT has expired"))))).toBeNull();
  });
});
