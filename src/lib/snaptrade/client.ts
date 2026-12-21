import "server-only";
import { Snaptrade, SnaptradeAuth } from "snaptrade-typescript-sdk";

/** A SnapTrade Personal API key: it reads one person's own brokerage accounts. */
export interface SnaptradeKey {
  clientId: string;
  consumerKey: string;
}

export type SnaptradeClient = Snaptrade<ReturnType<typeof SnaptradeAuth.personalApiKey>>;

/**
 * The key in the server's environment (SNAPTRADE_CLIENT_ID / SNAPTRADE_CONSUMER_KEY).
 * Used only for the app owner (OWNER_EMAIL) until they save a key of their own.
 */
export function serverKey(): SnaptradeKey | null {
  const clientId = process.env.SNAPTRADE_CLIENT_ID?.trim();
  const consumerKey = process.env.SNAPTRADE_CONSUMER_KEY?.trim();
  return clientId && consumerKey ? { clientId, consumerKey } : null;
}

/** An SDK client for one person's key. Cheap to build; nothing is shared between keys. */
export function snaptradeClient(key: SnaptradeKey): SnaptradeClient {
  return new Snaptrade({ auth: SnaptradeAuth.personalApiKey(key) });
}
