/**
 * Page, typeface and font files shared by every resume and letter design
 * (TAD 8). Sizes, spacing and colours per design are in `designs.ts`.
 */
export const PAGE = {
  /** A4 in points (210 × 297 mm). */
  width: 595.28,
  height: 841.89,
  /** 18 mm, the default before a design sets its own. */
  margin: 51,
} as const

export const FONT = {
  family: "Source Sans 3",
  body: 10,
  lineHeight: 1.35,
} as const

export const COLOR = {
  text: "#000000",
} as const

/** Fonts served from /public and read from disk by the PDF route. */
export const FONT_FILES = [
  { file: "source-sans-3-latin-400-normal.woff", fontWeight: 400, fontStyle: "normal" },
  { file: "source-sans-3-latin-400-italic.woff", fontWeight: 400, fontStyle: "italic" },
  { file: "source-sans-3-latin-600-normal.woff", fontWeight: 600, fontStyle: "normal" },
  { file: "source-sans-3-latin-700-normal.woff", fontWeight: 700, fontStyle: "normal" },
] as const

export const FONT_DIR = "/fonts/resume"
