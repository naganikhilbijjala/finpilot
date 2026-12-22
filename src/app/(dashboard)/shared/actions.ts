"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { findShare, recordView } from "@/lib/sharing/store";
import { VIEW_AS_COOKIE, VIEW_AS_MAX_AGE_S } from "@/lib/sharing/viewer";
import { getCurrentUser } from "@/lib/supabase/server";

/**
 * Opens a portfolio its owner shares with the signed-in user. Checks the share
 * now, logs the visit (the owner sees it), and remembers the choice in a
 * cookie that every later request checks again.
 */
export async function viewSharedPortfolio(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user?.email) redirect("/login?next=%2Fshared");

  const ownerId = String(formData.get("userId") ?? "");
  const share = ownerId && ownerId !== user.id ? await findShare(ownerId, user.email).catch(() => null) : null;
  if (!share) redirect("/shared?error=not-shared");

  await recordView(share.userId, user.email);
  (await cookies()).set(VIEW_AS_COOKIE, share.userId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: VIEW_AS_MAX_AGE_S,
  });
  redirect("/overview");
}

/** Back to the signed-in user's own portfolio. It only clears a cookie. */
export async function exitSharedPortfolio(): Promise<void> {
  (await cookies()).delete(VIEW_AS_COOKIE);
  redirect("/shared");
}
