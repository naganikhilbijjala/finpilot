import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { isOwnerEmail } from "@/lib/snaptrade/owner";
import { getCurrentUser } from "@/lib/supabase/server";
import { getShare, type Share } from "./store";

/** Holds the id of the user whose shared portfolio the admin is looking at. */
export const VIEW_AS_COOKIE = "finscope-view-as";
export const VIEW_AS_MAX_AGE_S = 8 * 60 * 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Whose portfolio this request shows, when it isn't the signed-in user's own.
 * Checked on every request, so it ends the moment any condition stops holding:
 * the signed-in user must be the admin, and the other user must still be
 * sharing. The cookie alone grants nothing.
 */
export const getViewingAs = cache(async (): Promise<Share | null> => {
  const id = (await cookies()).get(VIEW_AS_COOKIE)?.value;
  if (!id || !UUID.test(id)) return null;

  const user = await getCurrentUser();
  if (!user || !isOwnerEmail(user.email) || user.id === id) return null;

  try {
    return await getShare(id);
  } catch (err) {
    console.error("Checking a portfolio share failed:", err instanceof Error ? err.message : "unknown error");
    return null;
  }
});

export const READ_ONLY_MESSAGE =
  "You're viewing someone else's shared portfolio, which is read-only. Exit to make changes.";
