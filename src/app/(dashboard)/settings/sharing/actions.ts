"use server";

import { revalidatePath } from "next/cache";
import { SharingTableMissingError, startSharing, stopSharing } from "@/lib/sharing/store";
import { READ_ONLY_MESSAGE, getViewingAs } from "@/lib/sharing/viewer";
import { isOwnerEmail } from "@/lib/snaptrade/owner";
import { getCurrentUser } from "@/lib/supabase/server";

export interface SharingState {
  ok: boolean;
  message: string;
}

/** Turns sharing on or off for the signed-in user. The user id comes from the session only. */
export async function setSharing(_prev: SharingState | null, formData: FormData): Promise<SharingState> {
  if (await getViewingAs()) return { ok: false, message: READ_ONLY_MESSAGE };
  const user = await getCurrentUser();
  if (!user?.email) return { ok: false, message: "You must be logged in" };
  if (isOwnerEmail(user.email)) return { ok: false, message: "You're the admin: there's no one to share with." };

  const on = formData.get("share") === "on";
  try {
    if (on) await startSharing(user.id, user.email);
    else await stopSharing(user.id);
  } catch (err) {
    if (err instanceof SharingTableMissingError) return { ok: false, message: err.message };
    console.error("Changing sharing failed:", err instanceof Error ? err.message : "unknown error");
    return { ok: false, message: "Something went wrong on the server. Try again in a minute." };
  }
  revalidatePath("/settings/sharing");
  return {
    ok: true,
    message: on
      ? "Sharing is on. The admin can now view your portfolio, read-only."
      : "Sharing is off. The admin can no longer view your portfolio.",
  };
}
