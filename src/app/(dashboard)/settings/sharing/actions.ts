"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { addGrant, normalizeEmail, removeGrant, SharingTableMissingError } from "@/lib/sharing/store";
import { READ_ONLY_MESSAGE, getViewingAs } from "@/lib/sharing/viewer";
import { getCurrentUser } from "@/lib/supabase/server";

export interface SharingState {
  ok: boolean;
  message: string;
}

const Email = z.string().trim().toLowerCase().email("Enter a valid email address").max(320);

async function change(run: (userId: string, email: string) => Promise<SharingState>): Promise<SharingState> {
  if (await getViewingAs()) return { ok: false, message: READ_ONLY_MESSAGE };
  // The owner is always the signed-in user, from the session, never from the form.
  const user = await getCurrentUser();
  if (!user?.email) return { ok: false, message: "You must be logged in" };
  try {
    const result = await run(user.id, user.email);
    revalidatePath("/settings/sharing");
    return result;
  } catch (err) {
    if (err instanceof SharingTableMissingError) return { ok: false, message: err.message };
    console.error("Changing sharing failed:", err instanceof Error ? err.message : "unknown error");
    return { ok: false, message: "Something went wrong on the server. Try again in a minute." };
  }
}

/** Lets someone, by the email they sign in with, view the signed-in user's portfolio. */
export async function shareWith(_prev: SharingState | null, formData: FormData): Promise<SharingState> {
  const parsed = Email.safeParse(formData.get("email"));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Enter a valid email address" };
  return change(async (userId, email) => {
    if (parsed.data === normalizeEmail(email)) return { ok: false, message: "That's your own email." };
    await addGrant(userId, email, parsed.data);
    return {
      ok: true,
      message: `Shared with ${parsed.data}. Once they sign in with that email, they'll find it under Shared with me.`,
    };
  });
}

/** Stops sharing with one person. Takes effect on their next click. */
export async function stopSharingWith(formData: FormData): Promise<void> {
  const parsed = Email.safeParse(formData.get("email"));
  if (!parsed.success) return;
  await change(async (userId) => {
    await removeGrant(userId, parsed.data);
    return { ok: true, message: "" };
  });
}
