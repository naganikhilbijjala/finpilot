import { describe, expect, it } from "vitest";
import { safeNext, withNext } from "../next";

describe("safeNext", () => {
  it("keeps paths on this site and refuses anything else", () => {
    expect(safeNext("/checkup?view=all")).toBe("/checkup?view=all");
    expect(safeNext("https://evil.example")).toBe("/dashboard");
    expect(safeNext("//evil.example")).toBe("/dashboard");
    expect(safeNext("/\\evil.example")).toBe("/dashboard");
    expect(safeNext("/login?next=/x")).toBe("/dashboard");
    expect(safeNext(null)).toBe("/dashboard");
  });

  it("builds sign-in links that carry the return page", () => {
    expect(withNext("/login", "/tax-losses")).toBe("/login?next=%2Ftax-losses");
    expect(withNext("/signup", "/dashboard")).toBe("/signup");
  });
});
