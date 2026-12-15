import { z } from "zod"

import { MAX_LINK, MAX_LINK_LABEL } from "@/features/library/lib/links"

/**
 * The resume snapshot (TAD 4.3). A resume's draft and every saved version use
 * this shape. Each block copies its text from the library and keeps a pointer
 * to where it came from, so library edits never change a saved resume.
 *
 * This file is shared by the browser (builder, preview) and the server
 * (Server Actions, PDF route), so it must stay free of React and Supabase.
 */

export const MAX_TEXT = 2_000
export const MAX_LINE = 300

const line = z.string().max(MAX_LINE)
const id = z.string().min(1).max(64)

export const SECTION_TYPES = [
  "summary",
  "experience",
  "education",
  "certifications",
  "projects",
  "volunteer",
  "publications",
  "awards",
  "languages",
  "skills",
  "additional",
  "custom",
] as const
export type SectionType = (typeof SECTION_TYPES)[number]

/** Where a block came from: a library item, a skill, a summary entry, or nothing (custom). */
export const blockSourceSchema = z
  .union([
    z.object({ itemId: z.uuid() }).strict(),
    z.object({ skillId: z.uuid() }).strict(),
    z.object({ entryId: z.uuid() }).strict(),
  ])
  .nullable()

export const blockSchema = z.object({
  id,
  source: blockSourceSchema,
  text: z.string().max(MAX_TEXT),
  /** Optional web address printed at the end of the point as `linkLabel` ("Case study"; "Link" when blank). */
  link: z.string().max(MAX_LINK).optional(),
  linkLabel: z.string().max(MAX_LINK_LABEL).optional(),
  /** Resume-only wording (PRD D5). Custom blocks are always edited. */
  edited: z.boolean(),
})

export const entrySchema = z.object({
  id,
  source: z.object({ entryId: z.uuid(), syncedAt: z.iso.datetime({ offset: true }) }).nullable(),
  title: line,
  organization: line,
  location: line,
  dates: line,
  /** Field of study, language level and the like. */
  detail: line,
  description: z.string().max(MAX_TEXT),
  tools: line,
  link: line,
  /** True once any of the fields above were changed for this resume only. */
  edited: z.boolean(),
  blocks: z.array(blockSchema).max(100),
})

export const sectionSchema = z.object({
  id,
  type: z.enum(SECTION_TYPES),
  title: z.string().max(80),
  /** Entry sections (experience, education…) hold entries. */
  entries: z.array(entrySchema).max(100),
  /** List sections (summary, skills, custom) hold blocks. */
  blocks: z.array(blockSchema).max(200),
})

export const headerSchema = z.object({
  name: line,
  headline: line,
  email: line,
  phone: line,
  location: line,
  links: z.array(z.object({ label: line, url: line })).max(6),
})

/** The PDF's look (style guide 8.3): every design is one column of real text, so all of them read cleanly in ATS. */
export const DESIGN_IDS = ["classic", "accent", "modern", "bar"] as const
export type DesignId = (typeof DESIGN_IDS)[number]
/** Body text 9, 9.5 or 10.5 pt; spacing scales with it. */
export const SIZE_IDS = ["compact", "standard", "roomy"] as const
export type SizeId = (typeof SIZE_IDS)[number]

/** Older drafts and versions have no design or size; they read as Classic, Standard. */
export const designSchema = z.enum(DESIGN_IDS).default("classic")
export const sizeSchema = z.enum(SIZE_IDS).default("standard")

export const snapshotSchema = z.object({
  template: z.literal("classic-v1"),
  design: designSchema,
  size: sizeSchema,
  header: headerSchema,
  sections: z.array(sectionSchema).max(30),
})

export type BlockSource = z.infer<typeof blockSourceSchema>
export type ResumeBlock = z.infer<typeof blockSchema>
export type ResumeEntry = z.infer<typeof entrySchema>
export type ResumeSection = z.infer<typeof sectionSchema>
export type ResumeHeader = z.infer<typeof headerSchema>
export type ResumeSnapshot = z.infer<typeof snapshotSchema>

/** Sections that list blocks directly rather than entries. */
export function isListSection(type: SectionType): boolean {
  return type === "summary" || type === "skills" || type === "custom"
}

export const SECTION_LABEL: Record<SectionType, string> = {
  summary: "Summary",
  experience: "Experience",
  education: "Education",
  certifications: "Certifications",
  projects: "Projects",
  volunteer: "Volunteering",
  publications: "Publications",
  awards: "Awards",
  languages: "Languages",
  skills: "Skills",
  additional: "Additional information",
  custom: "Custom section",
}

export const EMPTY_HEADER: ResumeHeader = { name: "", headline: "", email: "", phone: "", location: "", links: [] }

export function emptySnapshot(): ResumeSnapshot {
  return { template: "classic-v1", design: "classic", size: "standard", header: { ...EMPTY_HEADER, links: [] }, sections: [] }
}

/**
 * Read a stored draft or version. A brand-new row's `{}` reads as an empty
 * resume. Anything else that fails validation returns null, so the builder
 * can refuse to load it instead of autosaving an empty resume over it.
 */
export function readSnapshot(value: unknown): ResumeSnapshot | null {
  if (value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === 0) {
    return emptySnapshot()
  }
  const parsed = snapshotSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}
