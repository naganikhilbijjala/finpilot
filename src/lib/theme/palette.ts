import colors from "tailwindcss/colors";

// The app is styled with light-mode Tailwind classes. Dark mode changes what
// those classes mean instead of adding a dark: variant to each one: a shade
// that has to change is a CSS variable, set in :root and again in .dark.
//
// Text, backgrounds and borders are mapped separately. text-primary-600 has to
// get lighter on a dark page, while a bg-primary-600 button stays as it is.

type Rgb = [number, number, number];
type Shades = Record<string, string>;

const PRIMARY: Shades = {
  50: "#eef2ff",
  100: "#e0e7ff",
  200: "#c7d2fe",
  300: "#a5b4fc",
  400: "#818cf8",
  500: "#6366f1",
  600: "#4f46e5",
  700: "#4338ca",
  800: "#3730a3",
  900: "#312e81",
};

export const SURFACE = { light: "#ffffff", dark: "#141c2c" };
export const PAGE = { light: "#f8fafc", dark: "#0b111d" };

/** Cooler, bluer neutrals than Tailwind's default gray. */
const GRAY_LIGHT = colors.slate as unknown as Shades;
const GRAY_DARK: Shades = {
  50: "#1a2435",
  100: "#212d40",
  200: "#2c3a50",
  300: "#41516a",
  400: "#8593a8",
  500: "#9aa8bc",
  600: "#b3bfcf",
  700: "#cbd5e1",
  800: "#e2e8f0",
  900: "#f1f5f9",
  950: "#f8fafc",
};

const HUES: Record<string, Shades> = {
  primary: PRIMARY,
  ...Object.fromEntries(
    ["emerald", "green", "rose", "red", "amber", "sky", "blue", "violet"].map((name) => [
      name,
      colors[name as "emerald"] as unknown as Shades,
    ])
  ),
};

/** Shade used for text on dark. 950 is left alone: it's only used on bright amber. */
const TEXT_DARK: Record<string, string> = { 500: "400", 600: "400", 700: "300", 800: "300", 900: "200" };
/** How much of the hue shows through the dark surface. */
const BG_DARK: Record<string, number> = { 50: 0.14, 100: 0.22, 200: 0.32 };
const BORDER_DARK: Record<string, number> = { 100: 0.25, 200: 0.38, 300: 0.55 };

const toRgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const mix = (over: string, under: string, amount: number): Rgb => {
  const [a, b] = [toRgb(over), toRgb(under)];
  return a.map((v, i) => Math.round(v * amount + b[i] * (1 - amount))) as Rgb;
};

const light: Record<string, Rgb> = {};
const dark: Record<string, Rgb> = {};
/** Registers a colour with a value per theme; returns what Tailwind should use for it. */
function themed(name: string, lightValue: Rgb, darkValue: Rgb): string {
  light[name] = lightValue;
  dark[name] = darkValue;
  return `rgb(var(--${name}) / <alpha-value>)`;
}

const surface = themed("surface", toRgb(SURFACE.light), toRgb(SURFACE.dark));
const page = themed("page", toRgb(PAGE.light), toRgb(PAGE.dark));
const gray = Object.fromEntries(
  Object.keys(GRAY_DARK).map((s) => [s, themed(`gray-${s}`, toRgb(GRAY_LIGHT[s]), toRgb(GRAY_DARK[s]))])
);

const forHues = (shades: string[], prefix: string, darkOf: (hue: Shades, shade: string) => Rgb) =>
  Object.fromEntries(
    Object.entries(HUES).map(([name, hue]) => [
      name,
      Object.fromEntries(shades.map((s) => [s, themed(`${prefix}-${name}-${s}`, toRgb(hue[s]), darkOf(hue, s))])),
    ])
  );

/** For theme.extend in tailwind.config.ts. */
export const themeColors = {
  colors: { gray, primary: PRIMARY, page, surface },
  textColor: forHues(Object.keys(TEXT_DARK), "text", (hue, s) => toRgb(hue[TEXT_DARK[s]])),
  // bg-white is the card surface; text-white stays white.
  backgroundColor: {
    white: surface,
    ...forHues(Object.keys(BG_DARK), "bg", (hue, s) => mix(hue[500], SURFACE.dark, BG_DARK[s])),
  },
  borderColor: forHues(Object.keys(BORDER_DARK), "border", (hue, s) => mix(hue[500], SURFACE.dark, BORDER_DARK[s])),
};

const toVars = (values: Record<string, Rgb>) =>
  Object.fromEntries(Object.entries(values).map(([name, rgb]) => [`--${name}`, rgb.join(" ")]));

export const themeVars = { light: toVars(light), dark: toVars(dark) };
