import { z } from "zod"

import { designSchema, headerSchema, MAX_LINE, MAX_TEXT, sizeSchema, type ResumeHeader } from "@/features/resumes/lib/snapshot"

/**
 * The cover letter snapshot (PRD 8, TAD 4.5). A letter's draft and every
 * saved version use this shape: the sender's contact header (the same shape
 * as a resume's), the date and recipient, a greeting, paragraph blocks and a
 * sign-off. Paragraphs may cite library rows they draw on (`sources`), so the
 * AI draft can be checked against the library.
 *
 * Shared by the browser and the server: no React or Supabase here.
 */

const line = z.string().max(MAX_LINE)
const id = z.string().min(1).max(64)

export const PARAGRAPH_ROLES = ["opening", "body", "closing"] as const
export type ParagraphRole = (typeof PARAGRAPH_ROLES)[number]

export const paragraphSchema = z.object({
  id,
  role: z.enum(PARAGRAPH_ROLES),
  text: z.string().max(MAX_TEXT),
  /** Library entry, item or skill ids this paragraph draws on. */
  sources: z.array(z.uuid()).max(40),
  /** True once the person changed AI-written text. */
  edited: z.boolean(),
})

export const recipientSchema = z.object({
  name: line,
  title: line,
  company: line,
  address: line,
})

/**
 * What the person knows about the company, for the AI draft: facts they
 * ticked (null until they change the ticks: then the facts the job analysis
 * found in the posting are used) and their own reasons, in their words.
 * Never printed; it only feeds the AI.
 */
export const researchSchema = z.object({
  facts: z.array(line).max(12).nullable(),
  angle: z.string().max(1_500),
})
export type LetterResearch = z.infer<typeof researchSchema>
export const EMPTY_RESEARCH: LetterResearch = { facts: null, angle: "" }

export const letterSchema = z.object({
  template: z.literal("letter-v1"),
  /** The same designs and sizes as resumes, so a letter can match its resume. */
  design: designSchema,
  size: sizeSchema,
  header: headerSchema,
  date: line,
  recipient: recipientSchema,
  greeting: line,
  paragraphs: z.array(paragraphSchema).max(12),
  signOff: line,
  signature: line,
  /** Older letters have none. */
  research: researchSchema.default(EMPTY_RESEARCH),
})

export type LetterParagraph = z.infer<typeof paragraphSchema>
export type LetterRecipient = z.infer<typeof recipientSchema>
export type LetterSnapshot = z.infer<typeof letterSchema>
export type LetterHeader = ResumeHeader

export const ROLE_LABEL: Record<ParagraphRole, string> = {
  opening: "Opening",
  body: "Body",
  closing: "Closing",
}

export const EMPTY_RECIPIENT: LetterRecipient = { name: "", title: "", company: "", address: "" }

export function emptyLetter(): LetterSnapshot {
  return {
    template: "letter-v1",
    design: "classic",
    size: "standard",
    header: { name: "", headline: "", email: "", phone: "", location: "", links: [] },
    date: "",
    recipient: { ...EMPTY_RECIPIENT },
    greeting: "",
    paragraphs: [],
    signOff: "",
    signature: "",
    research: { ...EMPTY_RESEARCH },
  }
}

/**
 * Read a stored draft or version. A brand-new row's `{}` reads as an empty
 * letter; anything else that fails validation is null, so the editor refuses
 * to open it rather than autosave an empty letter over it.
 */
export function readLetter(value: unknown): LetterSnapshot | null {
  if (value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === 0) return emptyLetter()
  const parsed = letterSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}
