/**
 * letter-v1 measurements in points, on top of the resume tokens (font,
 * colours, page). The PDF and the HTML preview both read these.
 */
export const LETTER = {
  /** Letters read better with a little more margin than a resume. */
  extraMargin: 6,
  body: 10.5,
  lineHeight: 1.45,
  afterHeader: 18,
  betweenBlocks: 14,
  betweenParagraphs: 10,
  signatureGap: 18,
} as const
