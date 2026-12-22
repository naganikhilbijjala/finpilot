"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { hasEncryptionKey } from "@/lib/crypto/sealed";
import { forgetActivities } from "@/lib/snaptrade/activities";
import { snaptradeClient } from "@/lib/snaptrade/client";
import { deleteKey, MissingTableError, saveKey } from "@/lib/snaptrade/credentials";
import { describeError, httpStatusOf } from "@/lib/snaptrade/errors";
import { isInvestmentAccount } from "@/lib/snaptrade/normalize";
import { forgetSnapshot } from "@/lib/snaptrade/snapshot";
import { READ_ONLY_MESSAGE, getViewingAs } from "@/lib/sharing/viewer";
import { getCurrentUser } from "@/lib/supabase/server";

export interface KeyState {
  ok: boolean;
  message: string;
}

// SnapTrade keys are opaque tokens: no spaces, and nowhere near 200 characters.
const Token = (label: string) =>
  z
    .string()
    .trim()
    .min(8, `${label} looks too short`)
    .max(200, `${label} looks too long`)
    .regex(/^\S+$/, `${label} shouldn't contain spaces`);

const Payload = z.object({ clientId: Token("Client ID"), consumerKey: Token("Consumer key") });

const TEST_TIMEOUT_MS = 15_000;

function forgetCachedData(userId: string) {
  forgetSnapshot(userId);
  forgetActivities(userId);
  revalidatePath("/", "layout");
}

/**
 * Checks the key with SnapTrade, then stores it encrypted for the signed-in
 * user. The user id always comes from the session, never from the form. The
 * key is never logged or sent back to the browser.
 */
async function saveKeyUnsafe(formData: FormData): Promise<KeyState> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "You must be logged in" };

  const parsed = Payload.safeParse({ clientId: formData.get("clientId"), consumerKey: formData.get("consumerKey") });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the key and try again" };
  if (!hasEncryptionKey()) {
    return { ok: false, message: "The server isn't set up to store keys yet (BROKERAGE_ENCRYPTION_KEY is missing). Ask the app's owner." };
  }

  let accounts: number;
  try {
    const call = snaptradeClient(parsed.data).accountInformation.listAllUserAccounts();
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), TEST_TIMEOUT_MS));
    accounts = ((await Promise.race([call, timeout])).data.results ?? []).filter(isInvestmentAccount).length;
  } catch (err) {
    const status = httpStatusOf(err);
    return {
      ok: false,
      message:
        status === 401 || status === 403
          ? "SnapTrade didn't accept this key. Check you copied the Client ID and Consumer key from the same Personal key."
          : `Couldn't check the key with SnapTrade (${describeError(err)}). Try again in a minute.`,
    };
  }

  try {
    await saveKey(user.id, parsed.data);
  } catch (err) {
    console.error("Saving a brokerage key failed:", err instanceof Error ? err.message : "unknown error");
    return { ok: false, message: err instanceof MissingTableError ? err.message : "Couldn't save the key. Try again." };
  }

  forgetCachedData(user.id);
  return {
    ok: true,
    message:
      accounts === 0
        ? "Saved. SnapTrade doesn't show any accounts on this key yet: link your brokerage in SnapTrade, then reload."
        : `Saved. SnapTrade shows ${accounts} ${accounts === 1 ? "account" : "accounts"}; your brokerage pages now use them.`,
  };
}

async function removeKeyUnsafe(): Promise<KeyState> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "You must be logged in" };
  try {
    await deleteKey(user.id);
  } catch (err) {
    console.error("Removing a brokerage key failed:", err instanceof Error ? err.message : "unknown error");
    return { ok: false, message: "Couldn't remove the key. Try again." };
  }
  forgetCachedData(user.id);
  return { ok: true, message: "Removed. The app no longer has your key." };
}

/** Never throws: an unexpected failure comes back as a message, not a crashed page. */
async function safely(label: string, run: () => Promise<KeyState>): Promise<KeyState> {
  try {
    return await run();
  } catch (err) {
    // The message only: never the error object, which could carry the submitted key.
    console.error(`${label} failed:`, err instanceof Error ? err.message : "unknown error");
    return { ok: false, message: "Something went wrong on the server. Try again in a minute." };
  }
}

export async function saveBrokerageKey(_prev: KeyState | null, formData: FormData): Promise<KeyState> {
  if (await getViewingAs()) return { ok: false, message: READ_ONLY_MESSAGE };
  return safely("Saving a brokerage key", () => saveKeyUnsafe(formData));
}

/** Deletes the signed-in user's saved key and forgets their cached accounts. */
export async function removeBrokerageKey(): Promise<KeyState> {
  if (await getViewingAs()) return { ok: false, message: READ_ONLY_MESSAGE };
  return safely("Removing a brokerage key", removeKeyUnsafe);
}
