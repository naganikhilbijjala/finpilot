import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { open, seal, SealedKeyMissingError } from "../sealed";

const KEY = randomBytes(32).toString("base64");

describe("sealed secrets", () => {
  beforeEach(() => {
    process.env.BROKERAGE_ENCRYPTION_KEY = KEY;
  });
  afterEach(() => {
    delete process.env.BROKERAGE_ENCRYPTION_KEY;
  });

  it("round-trips and never contains the plaintext", () => {
    const secret = JSON.stringify({ clientId: "CLIENT-1234", consumerKey: "super-secret-consumer-key" });
    const sealed = seal(secret, "user-a");
    expect(sealed).not.toContain("super-secret");
    expect(sealed).not.toContain("CLIENT");
    expect(open(sealed, "user-a")).toBe(secret);
  });

  it("uses a fresh IV, so the same secret seals differently each time", () => {
    expect(seal("same", "user-a")).not.toBe(seal("same", "user-a"));
  });

  it("won't open for another user (a row's ciphertext copied elsewhere)", () => {
    const sealed = seal("secret", "user-a");
    expect(() => open(sealed, "user-b")).toThrow();
  });

  it("detects tampering", () => {
    const [v, iv, tag, body] = seal("secret value", "user-a").split(".");
    const flipped = Buffer.from(body, "base64url");
    flipped[0] ^= 1;
    expect(() => open([v, iv, tag, flipped.toString("base64url")].join("."), "user-a")).toThrow();
  });

  it("won't open with a different server key", () => {
    const sealed = seal("secret", "user-a");
    process.env.BROKERAGE_ENCRYPTION_KEY = randomBytes(32).toString("base64");
    expect(() => open(sealed, "user-a")).toThrow();
  });

  it("refuses to work without a proper key", () => {
    delete process.env.BROKERAGE_ENCRYPTION_KEY;
    expect(() => seal("secret", "user-a")).toThrow(SealedKeyMissingError);
    process.env.BROKERAGE_ENCRYPTION_KEY = Buffer.from("too short").toString("base64");
    expect(() => seal("secret", "user-a")).toThrow(/32 bytes/);
  });
});
