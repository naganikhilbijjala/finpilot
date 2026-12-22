import "server-only";
import { cache } from "react";
import { getViewingAs } from "@/lib/sharing/viewer";
import { getCurrentUser } from "@/lib/supabase/server";
import { serverKey, snaptradeClient, type SnaptradeClient, type SnaptradeKey } from "./client";
import { MissingTableError, readSavedKey } from "./credentials";
import { isOwnerEmail } from "./owner";

export type BrokerageAccess =
  | { state: "signed-out" }
  | {
      state: "connected";
      userId: string;
      key: SnaptradeKey;
      /** "saved": the user's own encrypted key. "server": the owner's key from the environment. */
      source: "saved" | "server";
      hint: string | null;
      savedAt: string | null;
    }
  | { state: "not-connected"; userId: string }
  /** A key is saved but can't be decrypted (the server's encryption key changed or is missing). */
  | { state: "unreadable"; userId: string; message: string };

/**
 * The SnapTrade access for this request, worked out once: the signed-in
 * user's own, or, while the admin views a portfolio someone shared with them,
 * that person's (read-only: nothing here writes, and the key never leaves the server).
 */
export const getBrokerageAccess = cache(async (): Promise<BrokerageAccess> => {
  const user = await getCurrentUser();
  if (!user) return { state: "signed-out" };

  const shared = await getViewingAs();
  if (shared) {
    try {
      const saved = await readSavedKey(shared.userId);
      if (!saved) return { state: "not-connected", userId: shared.userId };
      return { state: "connected", userId: shared.userId, key: saved.key, source: "saved", hint: null, savedAt: null };
    } catch (err) {
      console.error("Couldn't read a shared brokerage key:", err instanceof Error ? err.message : "unknown error");
      return { state: "unreadable", userId: shared.userId, message: "This person's SnapTrade key couldn't be read." };
    }
  }

  let saved = null;
  try {
    saved = await readSavedKey(user.id);
  } catch (err) {
    if (err instanceof MissingTableError) {
      // Before the migration runs, the owner keeps working on the server key.
      console.error(err.message);
    } else {
      // Never log the error object itself: it could hold ciphertext.
      console.error("Couldn't read a saved brokerage key:", err instanceof Error ? err.message : "unknown error");
      return {
        state: "unreadable",
        userId: user.id,
        message: "Your saved SnapTrade key couldn't be read. Enter it again in Settings, Brokerage.",
      };
    }
  }
  if (saved) {
    return { state: "connected", userId: user.id, key: saved.key, source: "saved", hint: saved.hint, savedAt: saved.updatedAt };
  }

  const fallback = isOwnerEmail(user.email) ? serverKey() : null;
  if (fallback) return { state: "connected", userId: user.id, key: fallback, source: "server", hint: null, savedAt: null };
  return { state: "not-connected", userId: user.id };
});

export const NOT_CONNECTED_MESSAGE = "Connect your SnapTrade account in Settings, Brokerage to see your accounts here.";

export class BrokerageNotConnectedError extends Error {
  constructor(message = NOT_CONNECTED_MESSAGE) {
    super(message);
  }
}

/** For data loaders: the signed-in user's id and SnapTrade client, or throws. */
export async function requireBrokerage(): Promise<{ userId: string; client: SnaptradeClient }> {
  const access = await getBrokerageAccess();
  if (access.state === "connected") return { userId: access.userId, client: snaptradeClient(access.key) };
  if (access.state === "unreadable") throw new BrokerageNotConnectedError(access.message);
  throw new BrokerageNotConnectedError();
}

export type BrokerageCheck =
  | { ok: true; userId: string }
  | { ok: false; status: 401 | 403; message: string };

/** For pages and API routes: signed in and connected, or why not. */
export async function checkBrokerage(): Promise<BrokerageCheck> {
  const access = await getBrokerageAccess();
  if (access.state === "signed-out") return { ok: false, status: 401, message: "You must be logged in" };
  if (access.state === "connected") return { ok: true, userId: access.userId };
  return { ok: false, status: 403, message: access.state === "unreadable" ? access.message : NOT_CONNECTED_MESSAGE };
}

export const hasBrokerage = async () => (await getBrokerageAccess()).state === "connected";
