import { Be_Vietnam_Pro, Prata } from "next/font/google";

/**
 * Showroom typography (owner choice 2026-11-30, option A): Prata for display
 * text, Be Vietnam Pro for UI and body text. Both SIL Open Font License 1.1
 * with the `vietnamese` subset (Prata is already used by the Se Duyên
 * renderer). Self-hosted by next/font at build time; no runtime request to
 * Google.
 *
 * Prata ships a single upright weight (400). The showroom roots set
 * `font-synthesis: none`, so display text never gets a faux bold or faux
 * italic; emphasis inside headings is carried by colour.
 */

const display = Prata({
  weight: "400",
  style: "normal",
  subsets: ["latin", "vietnamese"],
  display: "swap",
  variable: "--sr-font-display",
});

const sans = Be_Vietnam_Pro({
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  subsets: ["latin", "vietnamese"],
  display: "swap",
  variable: "--sr-font-sans",
});

export const SHOWROOM_FONT_VARIABLES_CLASS_NAME = [display.variable, sans.variable].join(" ");
