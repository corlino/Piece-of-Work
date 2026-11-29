/**
 * classic-v1 template measurements (TAD 8), in points. The PDF and the HTML
 * preview both read these, so the preview matches the export. The exported
 * resume is deliberately plain (style guide 8.3): black text, one column,
 * standard headings, no app branding.
 */
export const PAGE = {
  /** A4 in points (210 × 297 mm). */
  width: 595.28,
  height: 841.89,
  /** 18 mm. */
  margin: 51,
} as const

export const FONT = {
  family: "Source Sans 3",
  name: 22,
  headline: 11.5,
  contact: 9.5,
  heading: 11,
  title: 10.5,
  body: 10,
  small: 9.5,
  lineHeight: 1.35,
} as const

export const SPACE = {
  afterHeader: 14,
  beforeSection: 12,
  afterHeading: 6,
  betweenEntries: 8,
  bulletIndent: 12,
  betweenBullets: 2,
  ruleWidth: 0.75,
} as const

export const COLOR = {
  text: "#000000",
  muted: "#444444",
  rule: "#000000",
} as const

/** Fonts served from /public and read from disk by the PDF route. */
export const FONT_FILES = [
  { file: "source-sans-3-latin-400-normal.woff", fontWeight: 400, fontStyle: "normal" },
  { file: "source-sans-3-latin-400-italic.woff", fontWeight: 400, fontStyle: "italic" },
  { file: "source-sans-3-latin-600-normal.woff", fontWeight: 600, fontStyle: "normal" },
  { file: "source-sans-3-latin-700-normal.woff", fontWeight: 700, fontStyle: "normal" },
] as const

export const FONT_DIR = "/fonts/resume"
