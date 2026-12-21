import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// Authenticated encryption for secrets kept in the database (users' SnapTrade
// keys). AES-256-GCM with a fresh 96-bit IV per value. The key lives only in
// the server's environment, never in the database, so a leaked table or backup
// alone reveals nothing. `context` (e.g. the owning user's id) is bound in as
// additional data: a sealed value copied onto another row won't open there.

const VERSION = "v1";
const IV_BYTES = 12;
const KEY_ENV = "BROKERAGE_ENCRYPTION_KEY";

export class SealedKeyMissingError extends Error {
  constructor() {
    super(`${KEY_ENV} isn't set on the server, so brokerage keys can't be stored or read`);
  }
}

/** The 32-byte key, from base64 (`openssl rand -base64 32`). */
function encryptionKey(): Buffer {
  const raw = process.env[KEY_ENV]?.trim();
  if (!raw) throw new SealedKeyMissingError();
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error(`${KEY_ENV} must be 32 bytes, base64-encoded (openssl rand -base64 32)`);
  return key;
}

export const hasEncryptionKey = () => Boolean(process.env[KEY_ENV]?.trim());

export function seal(plaintext: string, context: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  cipher.setAAD(Buffer.from(context, "utf8"));
  const body = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv, tag, body].map((p) => (typeof p === "string" ? p : p.toString("base64url"))).join(".");
}

/** Throws if the value was tampered with, sealed for another context, or sealed with another key. */
export function open(sealed: string, context: string): string {
  const [version, iv, tag, body, ...rest] = sealed.split(".");
  if (version !== VERSION || !iv || !tag || !body || rest.length) throw new Error("Unrecognised sealed value");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64url"));
  decipher.setAAD(Buffer.from(context, "utf8"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(body, "base64url")), decipher.final()]).toString("utf8");
}
