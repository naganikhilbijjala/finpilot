// Which "Add to Home Screen" steps to show on an iPhone or iPad. Apple gives
// web pages no install button, and the path differs by browser and iOS version.

export type IosBrowser =
  /** Safari on iOS 26+: Share moved behind the ··· button. */
  | "safari26"
  /** Safari before iOS 26: Share button in the toolbar. */
  | "safari"
  /** Chrome or Edge: Share in the address bar. */
  | "chrome"
  | "edge"
  /** Brave, Firefox, in-app browsers...: can't add web apps; open in Safari instead. */
  | "other";

export function isIosDevice(ua: string, platform = "", maxTouchPoints = 0): boolean {
  // iPadOS reports itself as a Mac; touch support gives it away.
  return /iPad|iPhone|iPod/.test(ua) || (platform === "MacIntel" && maxTouchPoints > 1);
}

/**
 * Brave on iOS sends Safari's exact user agent, so pass `brave` when
 * `navigator.brave` exists. Other browsers mark themselves in the UA.
 */
export function iosBrowser(ua: string, brave = false): IosBrowser {
  if (brave) return "other";
  if (/CriOS\//.test(ua)) return "chrome";
  if (/EdgiOS\//.test(ua)) return "edge";
  if (/FxiOS|OPiOS|OPT\/|DuckDuckGo|GSA\/|FBAN|FBAV|Instagram|Line\/|Snapchat|LinkedInApp|Twitter/.test(ua))
    return "other";
  if (!/Safari\//.test(ua)) return "other"; // in-app web views usually drop "Safari"
  const version = Number(/Version\/(\d+)/.exec(ua)?.[1] ?? 0);
  return version >= 26 ? "safari26" : "safari";
}
