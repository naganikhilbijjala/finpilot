"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getShare, recordView } from "@/lib/sharing/store";
import { VIEW_AS_COOKIE, VIEW_AS_MAX_AGE_S } from "@/lib/sharing/viewer";
import { checkOwner } from "@/lib/snaptrade/owner";

/**
 * Admin only: opens a portfolio its owner has chosen to share. Checks the
 * admin and the share now, logs the view (the owner sees it), and remembers
 * the choice in a cookie that every later request checks again.
 */
export async function viewSharedPortfolio(formData: FormData): Promise<void> {
  const owner = await checkOwner();
  if (!owner.ok) redirect("/dashboard");

  const userId = String(formData.get("userId") ?? "");
  const share = await getShare(userId).catch(() => null);
  if (!share) redirect("/admin/shared?error=not-shared");

  await recordView(share.userId);
  (await cookies()).set(VIEW_AS_COOKIE, share.userId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: VIEW_AS_MAX_AGE_S,
  });
  redirect("/overview");
}

/** Back to the admin's own portfolio. Anyone may call it: it only clears a cookie. */
export async function exitSharedPortfolio(): Promise<void> {
  (await cookies()).delete(VIEW_AS_COOKIE);
  redirect("/admin/shared");
}
