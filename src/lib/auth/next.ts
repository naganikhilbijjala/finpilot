// Where to send someone after they sign in: the page they originally opened.

export const DEFAULT_AFTER_SIGN_IN = "/dashboard";

/** Only paths on this site, so a crafted link can't send people elsewhere after signing in. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return DEFAULT_AFTER_SIGN_IN;
  // The sign-in pages themselves would loop.
  if (/^\/(login|signup|auth\/)/.test(next)) return DEFAULT_AFTER_SIGN_IN;
  return next;
}

/** "/login" or "/signup" carrying the page to return to, unless that's the default. */
export function withNext(path: "/login" | "/signup", next: string | null | undefined): string {
  const target = safeNext(next);
  return target === DEFAULT_AFTER_SIGN_IN ? path : `${path}?next=${encodeURIComponent(target)}`;
}
