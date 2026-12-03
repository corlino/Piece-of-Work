import type { DesignId, ResumeBlock, SizeId } from "../lib/snapshot"

/**
 * The resume and letter designs (style guide 8.3), in points. The PDFs and
 * the HTML previews both read `lookFor()`, so the preview matches the export.
 *
 * Every design keeps what ATS parsers need: one column of real text in
 * reading order, standard headings, no tables, icons or images. Heading
 * letter-spacing stays under 1pt: wider spacing extracts as "S U M M A R Y".
 */

export type HeadingStyle = "rule-below" | "rule-after" | "bar"

type DesignSpec = {
  label: string
  description: string
  align: "left" | "center"
  /** Name size at the Standard text size. */
  name: number
  nameWeight: 600 | 700
  nameUpper: boolean
  nameTracking: number
  /** Headline size relative to the body text. */
  headlineOffset: number
  headlineWeight: 400 | 600
  headlineUpper: boolean
  headingStyle: HeadingStyle
  headingOffset: number
  /** Job title and organisation on one line ("Designer | Acme"), or the organisation under the title. */
  orgInline: boolean
  /** A rule under the contact line. */
  headerRule: boolean
  separator: string
  color: {
    text: string
    muted: string
    rule: string
    name: string
    headline: string
    heading: string
    dates: string
    label: string
    bullet: string
  }
}

export const DESIGNS: Record<DesignId, DesignSpec> = {
  classic: {
    label: "Classic",
    description: "Black and grey, organisation under the title",
    align: "left",
    name: 21,
    nameWeight: 700,
    nameUpper: false,
    nameTracking: 0,
    headlineOffset: 1.5,
    headlineWeight: 400,
    headlineUpper: false,
    headingStyle: "rule-below",
    headingOffset: 0,
    orgInline: false,
    headerRule: false,
    separator: "|",
    color: {
      text: "#1A1A1A",
      muted: "#555555",
      rule: "#999999",
      name: "#111111",
      headline: "#333333",
      heading: "#111111",
      dates: "#333333",
      label: "#111111",
      bullet: "#1A1A1A",
    },
  },
  accent: {
    label: "Accent",
    description: "Navy name and headings, blue dates",
    align: "left",
    name: 24,
    nameWeight: 700,
    nameUpper: true,
    nameTracking: 0.3,
    headlineOffset: 0.5,
    headlineWeight: 600,
    headlineUpper: true,
    headingStyle: "rule-below",
    headingOffset: 0.5,
    orgInline: true,
    headerRule: false,
    separator: "|",
    color: {
      text: "#1A1A1A",
      muted: "#5B6573",
      rule: "#C5CFDB",
      name: "#1E3A5F",
      headline: "#2F6497",
      heading: "#1E3A5F",
      dates: "#2F6497",
      label: "#1E3A5F",
      bullet: "#1E3A5F",
    },
  },
  modern: {
    label: "Modern",
    description: "Centred header, teal headings with a line",
    align: "center",
    name: 23,
    nameWeight: 600,
    nameUpper: false,
    nameTracking: 0.3,
    headlineOffset: 1,
    headlineWeight: 400,
    headlineUpper: false,
    headingStyle: "rule-after",
    headingOffset: -0.5,
    orgInline: true,
    headerRule: true,
    separator: "·",
    color: {
      text: "#1A1A1A",
      muted: "#5E6566",
      rule: "#D3DADA",
      name: "#0E6B66",
      headline: "#0E6B66",
      heading: "#0E6B66",
      dates: "#5E6566",
      label: "#0E6B66",
      bullet: "#0E6B66",
    },
  },
  bar: {
    label: "Bar",
    description: "Indigo, a bar beside each heading",
    align: "left",
    name: 22,
    nameWeight: 700,
    nameUpper: false,
    nameTracking: 0,
    headlineOffset: 1.5,
    headlineWeight: 600,
    headlineUpper: false,
    headingStyle: "bar",
    headingOffset: 0,
    orgInline: true,
    headerRule: true,
    separator: "|",
    color: {
      text: "#1A1A1A",
      muted: "#5C5F6B",
      rule: "#E2E3EE",
      name: "#3B3F8F",
      headline: "#3B3F8F",
      heading: "#1D1F3D",
      dates: "#5C5F6B",
      label: "#1D1F3D",
      bullet: "#3B3F8F",
    },
  },
}

export const SIZES: Record<SizeId, { label: string; body: number; lineHeight: number; margin: number }> = {
  compact: { label: "Compact (9 pt)", body: 9, lineHeight: 1.22, margin: 40 },
  standard: { label: "Standard (9.5 pt)", body: 9.5, lineHeight: 1.25, margin: 46 },
  roomy: { label: "Roomy (10.5 pt)", body: 10.5, lineHeight: 1.32, margin: 51 },
}

/** Every measurement a renderer needs for one design at one size. */
export function lookFor(design: DesignId, size: SizeId) {
  const d = DESIGNS[design] ?? DESIGNS.classic
  const z = SIZES[size] ?? SIZES.standard
  const k = z.body / SIZES.standard.body
  const r = (n: number) => Math.round(n * k * 100) / 100
  return {
    ...d,
    margin: z.margin,
    lineHeight: z.lineHeight,
    font: {
      body: z.body,
      small: z.body - 0.5,
      name: d.name + (z.body - SIZES.standard.body) * 2,
      headline: z.body + d.headlineOffset,
      contact: z.body - 0.5,
      heading: z.body + d.headingOffset,
    },
    space: {
      afterHeader: r(10),
      headerRule: r(10),
      beforeSection: r(9),
      afterHeading: r(5),
      betweenEntries: r(6),
      betweenBullets: r(1.5),
      bulletIndent: r(10),
      headingTracking: 0.6,
      rule: 0.75,
      bar: 2.5,
    },
    letter: {
      body: z.body + 1,
      lineHeight: z.lineHeight + 0.2,
      /** Letters read better with a little more margin than a resume. */
      margin: z.margin + 8,
      afterHeader: r(16),
      betweenBlocks: r(12),
      betweenParagraphs: r(9),
      signatureGap: r(16),
    },
  }
}

export type Look = ReturnType<typeof lookFor>

/** A skills line: "Design tools: Figma, FigJam" has a label; "Figma" doesn't. */
export type SkillLine = { label: string | null; text: string }

const LABELLED = /^([^:\n]{1,40}):\s+([\s\S]+)$/

/**
 * Skills print as one comma-separated line, unless any of them is a
 * labelled group ("Design tools: Figma, FigJam"); then each prints on its
 * own line with the label in bold.
 */
export function skillLines(blocks: Pick<ResumeBlock, "text">[]): SkillLine[] {
  const texts = blocks.map((b) => b.text.trim()).filter(Boolean)
  if (!texts.some((t) => LABELLED.test(t))) return texts.length ? [{ label: null, text: texts.join(", ") }] : []
  return texts.map((t) => {
    const m = t.match(LABELLED)
    return m ? { label: m[1].trim(), text: m[2].trim() } : { label: null, text: t }
  })
}
