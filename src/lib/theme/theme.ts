export type Theme = "light" | "dark" | "system";

export const THEME_KEY = "finscope-theme";
/** Fired on window after the choice changes in this tab. */
export const THEME_EVENT = "finscope-theme-change";

/**
 * Runs in <head> before the page is painted, so a dark page never flashes
 * white. Also follows the device while on "system", and changes made in
 * another tab. Without a saved choice, the device decides.
 */
export const THEME_SCRIPT = `(function () {
  var media = window.matchMedia("(prefers-color-scheme: dark)");
  function apply() {
    var saved = null;
    try { saved = localStorage.getItem("${THEME_KEY}"); } catch (e) {}
    var dark = saved === "dark" || (saved !== "light" && media.matches);
    var root = document.documentElement.classList;
    if (root.contains("dark") === dark) return;
    // Without this, elements with a hover transition fade to the new theme after everything else.
    root.add("theme-switching");
    root.toggle("dark", dark);
    setTimeout(function () { root.remove("theme-switching"); }, 50);
  }
  apply();
  media.addEventListener("change", apply);
  window.addEventListener("storage", apply);
  window.addEventListener("${THEME_EVENT}", apply);
})();`;

export function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch {
    return "system";
  }
}

export function saveTheme(theme: Theme) {
  try {
    if (theme === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage is blocked: the device setting keeps deciding.
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

export function onThemeChange(listener: () => void) {
  window.addEventListener(THEME_EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(THEME_EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}
