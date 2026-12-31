import { describe, expect, it } from "vitest";
import { themeVars } from "../palette";

const luminance = (rgb: string) => {
  const [r, g, b] = rgb.split(" ").map((v) => {
    const c = Number(v) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const { dark, light } = themeVars;

describe("dark palette", () => {
  it("gives every light colour a dark value", () => {
    expect(Object.keys(dark)).toEqual(Object.keys(light));
  });

  it("keeps gray text readable on cards, the page and subtle fills", () => {
    for (const shade of [400, 500, 600, 700, 800, 900])
      for (const bg of ["surface", "page", "gray-50", "gray-100"])
        expect(contrast(dark[`--gray-${shade}`], dark[`--${bg}`]), `gray-${shade} on ${bg}`).toBeGreaterThan(4.4);
  });

  it("keeps coloured text readable on cards and on its own tint", () => {
    for (const name of Object.keys(dark).filter((k) => /^--text-.*-[6-9]00$/.test(k))) {
      const hue = name.split("-")[3];
      for (const bg of ["--surface", `--bg-${hue}-50`, `--bg-${hue}-100`])
        expect(contrast(dark[name], dark[bg]), `${name} on ${bg}`).toBeGreaterThan(4.4);
    }
  });
});
