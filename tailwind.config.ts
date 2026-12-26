import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";
import { themeColors, themeVars } from "./src/lib/theme/palette";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-inter)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: themeColors.colors,
      textColor: themeColors.textColor,
      backgroundColor: themeColors.backgroundColor,
      borderColor: themeColors.borderColor,
      boxShadow: {
        card: "0 1px 2px 0 rgb(15 23 42 / 0.04), 0 1px 3px 0 rgb(15 23 42 / 0.06)",
        elevated:
          "0 10px 30px -10px rgb(15 23 42 / 0.15), 0 4px 10px -4px rgb(15 23 42 / 0.08)",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-8px)" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.5s ease-out both",
        float: "float 6s ease-in-out infinite",
      },
    },
  },
  plugins: [plugin(({ addBase }) => addBase({ ":root": themeVars.light, ".dark": themeVars.dark }))],
};

export default config;
