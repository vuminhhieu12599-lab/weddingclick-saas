import { Be_Vietnam_Pro, Imperial_Script, Noto_Serif_Display } from "next/font/google";

/**
 * Rèm Nhung v1 — the `rem-nhung-classic` font preset: Noto Serif Display for
 * headings and text, Be Vietnam Pro for small labels and controls, Imperial
 * Script only for the couple's names. Self-hosted by the Next build (no font
 * CDN at runtime). All three are SIL OFL families with a `vietnamese` subset;
 * `preload: false` keeps them off other renderers' routes.
 * Tests mock `./fonts`: `next/font` loaders only run under the Next compiler.
 */
const serif = Noto_Serif_Display({
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  subsets: ["latin", "vietnamese"],
  display: "swap",
  preload: false,
  variable: "--rn-serif",
});

const sans = Be_Vietnam_Pro({
  weight: ["400", "500", "600"],
  style: "normal",
  subsets: ["latin", "vietnamese"],
  display: "swap",
  preload: false,
  variable: "--rn-sans",
});

const script = Imperial_Script({
  weight: "400",
  style: "normal",
  subsets: ["latin", "vietnamese"],
  display: "swap",
  preload: false,
  variable: "--rn-script",
});

/** Class names declaring `--rn-serif`, `--rn-sans` and `--rn-script`. */
export const REM_NHUNG_V1_FONT_VARIABLES_CLASS_NAME = [serif.variable, sans.variable, script.variable].join(" ");
