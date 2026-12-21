import { getCurrentUser } from "@/lib/supabase/server";

/**
 * The app owner (OWNER_EMAIL): may run admin actions such as the screener sync,
 * and uses the server's SnapTrade key until they save their own. Everyone's
 * brokerage data goes through access.ts, with their own key. Fails closed when
 * OWNER_EMAIL is unset.
 */
export function isOwnerEmail(email: string | null | undefined): boolean {
  const owner = process.env.OWNER_EMAIL?.trim().toLowerCase();
  return Boolean(owner && email && email.trim().toLowerCase() === owner);
}

export type OwnerCheck =
  | { ok: true; email: string }
  | { ok: false; status: 401 | 403; message: string };

export async function checkOwner(): Promise<OwnerCheck> {
  const user = await getCurrentUser();

  if (!user) {
    return { ok: false, status: 401, message: "You must be logged in" };
  }
  if (!isOwnerEmail(user.email)) {
    return {
      ok: false,
      status: 403,
      message: "SnapTrade data is only available to the app owner",
    };
  }
  return { ok: true, email: user.email! };
}
