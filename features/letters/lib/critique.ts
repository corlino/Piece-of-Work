import { z } from "zod"

import { tokens, type Matcher } from "@/features/ai/lib/match"
import { RELEVANCE, type Extraction } from "@/features/ai/lib/schemas"
import { keywordAlignment, rubricScore } from "@/features/ai/lib/score"
import { newNumbers, replaceIds } from "@/features/ai/lib/verify"

import { printableParagraphs, wordCount } from "./build"
import { ROLE_LABEL, type LetterSnapshot } from "./snapshot"

/**
 * The Manifestos letter critique (PRD 8), modelled on the resume critique
 * (TAD 6.3): Requirements Addressed and Keyword Alignment are counted in
 * code; the other five come from fixed rubric criteria the model rates 0 to
 * 4 with evidence, and the server turns ratings into scores.
 *
 * Shared by the browser and the server: no React or Supabase here.
 */

export const LETTER_RUBRIC_CATEGORIES = ["job_fit", "evidence", "opening_closing", "clarity_tone", "structure"] as const
export type LetterRubricCategory = (typeof LETTER_RUBRIC_CATEGORIES)[number]

export const LETTER_SCORE_CATEGORIES = [
  "job_fit",
  "evidence",
  "requirements_addressed",
  "opening_closing",
  "clarity_tone",
  "keyword_alignment",
  "structure",
] as const
export type LetterScoreCategory = (typeof LETTER_SCORE_CATEGORIES)[number]

export const LETTER_CATEGORY_LABEL: Record<LetterScoreCategory, string> = {
  job_fit: "Fit to the Job",
  evidence: "Evidence",
  requirements_addressed: "Requirements Addressed",
  opening_closing: "Opening and Closing",
  clarity_tone: "Clarity and Tone",
  keyword_alignment: "Keyword Alignment",
  structure: "Structure and Length",
}

/**
 * Fit and evidence weigh most. A letter isn't expected to cover every
 * requirement or keyword (the resume does that), so those count for less.
 */
export const LETTER_CATEGORY_WEIGHT: Record<LetterScoreCategory, number> = {
  job_fit: 3,
  evidence: 3,
  requirements_addressed: 2,
  opening_closing: 1.5,
  clarity_tone: 1.5,
  keyword_alignment: 1,
  structure: 1,
}

export const LETTER_RUBRIC: Record<LetterRubricCategory, { key: string; label: string }[]> = {
  job_fit: [
    { key: "jf_priorities", label: "The letter speaks to the job's main priorities" },
    { key: "jf_specific", label: "It is written for this role and company, not a generic letter" },
    { key: "jf_reason", label: "It gives a clear reason this person fits" },
    { key: "jf_company", label: "It shows real knowledge of the company and connects it to the person" },
  ],
  evidence: [
    { key: "ev_examples", label: "Claims are backed by specific examples from the person's experience" },
    { key: "ev_outcomes", label: "Examples show results, not only duties" },
    { key: "ev_relevant", label: "The examples chosen are the most relevant ones" },
  ],
  opening_closing: [
    { key: "oc_opening", label: "The opening names the role and gives a reason to read on" },
    { key: "oc_closing", label: "The closing invites a next step without new claims" },
    { key: "oc_fresh", label: "The opening and closing avoid stock phrases" },
  ],
  clarity_tone: [
    { key: "ct_concise", label: "Sentences are concise and easy to read" },
    { key: "ct_voice", label: "It sounds like a person: confident, never boastful" },
    { key: "ct_plain", label: "Wording is plain and free of clichés and filler" },
  ],
  structure: [
    { key: "sl_flow", label: "Each paragraph has one job and they follow on" },
    { key: "sl_length", label: "Length suits a cover letter, about 250 to 400 words" },
    { key: "sl_resume", label: "It adds to the resume rather than repeating it line by line" },
  ],
}

const RATED = "The AI rates each criterion 0 to 4 with evidence; the average is scaled to 100."

export const LETTER_METHOD: Record<LetterScoreCategory, string> = {
  job_fit: RATED,
  evidence: RATED,
  requirements_addressed:
    "Counted in code: the share of essential requirements that at least one paragraph speaks to. A letter needn't cover them all; the resume does that.",
  opening_closing: RATED,
  clarity_tone: RATED,
  keyword_alignment:
    "Counted in code: keywords found in the letter, weighted essential 3, preferred 2, supporting 1. A term counts once however often it appears.",
  structure: RATED,
}

export const LETTER_OVERALL_METHOD =
  "The overall score is a weighted average: Fit to the Job and Evidence count 3 times, Requirements Addressed 2 times, Opening and Closing and Clarity and Tone 1.5 times, Keyword Alignment and Structure and Length once."

/** Paragraph ids the model sees: B1, B2… for the paragraphs that print; `id` is the snapshot's paragraph id. */
export type LetterContext = { text: string; paragraphs: Map<string, { id: string; number: number; text: string }> }

const flat = (s: string) => s.replace(/\s+/g, " ").trim()

export function letterContext(letter: LetterSnapshot): LetterContext {
  const paragraphs = new Map<string, { id: string; number: number; text: string }>()
  const lines: string[] = []
  printableParagraphs(letter).forEach((p, i) => {
    const id = `B${i + 1}`
    paragraphs.set(id, { id: p.id, number: i + 1, text: flat(p.text) })
    lines.push(`[${id}] (${ROLE_LABEL[p.role].toLowerCase()}) ${flat(p.text)}`)
  })
  return { text: lines.join("\n\n"), paragraphs }
}

// ---------------------------------------------------------------------------
// Model answer and stored result
// ---------------------------------------------------------------------------

export const letterCritiqueOutput = z.object({
  assessment: z.string().describe("Three to five sentences on how well the letter makes the case for this job"),
  ratings: z.array(
    z.object({
      criterion: z.string().describe("A criterion key from the rubric, e.g. jf_priorities"),
      rating: z.number().int().min(0).max(4),
      evidence: z.string().describe("A short quote from the letter, or what is missing"),
    }),
  ),
  requirements: z.array(
    z.object({
      id: z.string().describe("An essential requirement id, e.g. R1"),
      paragraphs: z.array(z.string()).describe("Paragraph ids that speak to it, e.g. B2; empty if none"),
    }),
  ),
  strengths: z.array(z.string()),
  recommendations: z.array(
    z.object({
      text: z.string().describe("A specific, actionable change grounded in the letter or library"),
      paragraphs: z.array(z.string()).describe("Paragraph ids it concerns, may be empty"),
      requirements: z.array(z.string()).describe("Requirement ids it addresses, may be empty"),
    }),
  ),
})
export type LetterCritiqueOutput = z.infer<typeof letterCritiqueOutput>

export const letterCritiqueResultSchema = z.object({
  versionNo: z.number().int().positive(),
  assessment: z.string(),
  overall: z.number().int().min(0).max(100),
  scores: z.array(
    z.object({
      category: z.enum(LETTER_SCORE_CATEGORIES),
      score: z.number().int().min(0).max(100).nullable(),
      criteria: z.array(
        z.object({ key: z.string(), label: z.string(), rating: z.number().int().min(0).max(4), evidence: z.string() }),
      ),
      method: z.string(),
    }),
  ),
  requirements: z.array(z.object({ id: z.string(), text: z.string(), shown: z.boolean(), evidence: z.array(z.string()) })),
  keywords: z.array(z.object({ term: z.string(), relevance: z.enum(RELEVANCE), inLetter: z.boolean() })),
  strengths: z.array(z.string()),
  recommendations: z.array(
    z.object({
      text: z.string(),
      evidence: z.array(z.string()),
      requirements: z.array(z.string()),
      /** Snapshot ids of the paragraphs it concerns, so "Rewrite with this" can find them in the draft. */
      paragraphIds: z.array(z.string()).default([]),
      /** Library ids (entries, items, skills) it names, so a rewrite may draw on them. */
      sources: z.array(z.uuid()).default([]),
    }),
  ),
  wordCount: z.number().int().nonnegative(),
  /** Things to check before sending, found in code (numbers not in the library or job description). */
  checks: z.array(z.string()),
})
export type LetterCritiqueResult = z.infer<typeof letterCritiqueResultSchema>

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

export function letterOverallScore(scores: { category: LetterScoreCategory; score: number | null }[]): number {
  let total = 0
  let weight = 0
  for (const s of scores) {
    if (s.score === null) continue
    total += s.score * LETTER_CATEGORY_WEIGHT[s.category]
    weight += LETTER_CATEGORY_WEIGHT[s.category]
  }
  return weight === 0 ? 0 : Math.round(total / weight)
}

const ID = (s: string) => s.replace(/[[\]\s]/g, "").toUpperCase()

/** Real ids of the library rows a suggestion names by short id (E2, I14, S3), at most 10. */
function libraryMentions(text: string, ids: Map<string, string>): string[] {
  const found = [...text.matchAll(/\b([EIS]\d{1,4})\b/g)].map((m) => ids.get(m[1])).filter((id): id is string => Boolean(id))
  return [...new Set(found)].slice(0, 10)
}

/** A length note in words, against the 250 to 400 the rubric asks for. */
export function lengthCheck(words: number): string | null {
  if (words === 0) return null
  if (words < 200) return `The letter is ${words} words; most run 250 to 400.`
  if (words > 450) return `The letter is ${words} words; most run 250 to 400, so consider trimming.`
  return null
}

/** Turn the model's ratings and citations into the stored, explainable critique. */
export function buildLetterCritique({
  output,
  extraction,
  letter,
  context,
  matcher,
  versionNo,
  library = new Map(),
  libraryIds = new Map(),
  allowedText = "",
}: {
  output: LetterCritiqueOutput
  extraction: Extraction
  letter: LetterSnapshot
  context: LetterContext
  matcher: Matcher
  versionNo: number
  /** Library ids (E2, I14, S3) and their text, from pickedContext().sources. */
  library?: Map<string, string>
  /** Library short ids to the rows' real ids, from pickedContext().ids. */
  libraryIds?: Map<string, string>
  /** Text a number may come from besides the library: the job description, the letter's header. */
  allowedText?: string
}): LetterCritiqueResult {
  const paragraphs = context.paragraphs
  const quote = (id: string) => {
    const p = paragraphs.get(id)!
    return `Paragraph ${p.number}: ${p.text.length > 160 ? `${p.text.slice(0, 157).trimEnd()}…` : p.text}`
  }
  const known = (ids: string[]) => [...new Set(ids.map(ID))].filter((b) => paragraphs.has(b))
  const prose = (s: string) =>
    replaceIds(
      s.replace(/\[?\bB(\d{1,3})\b\]?/g, (match, n: string) => (paragraphs.has(`B${n}`) ? `paragraph ${n}` : match)),
      library,
    )

  const words = tokens(printableParagraphs(letter).map((p) => p.text).join(" \n "))
  const keywords = extraction.keywords.map((k) => ({ ...k, inLetter: matcher.matches(k.term, words) }))

  const cited = new Map(output.requirements.map((r) => [ID(r.id), known(r.paragraphs)]))
  const requirements = extraction.essential.map((q) => {
    const ids = cited.get(q.id) ?? []
    return { id: q.id, text: q.text, shown: ids.length > 0, evidence: ids.map(quote).slice(0, 3) }
  })

  const ratingByKey = new Map(output.ratings.map((r) => [r.criterion.trim().toLowerCase(), r]))
  const rated = (category: LetterRubricCategory) => {
    const criteria = LETTER_RUBRIC[category].flatMap((c) => {
      const r = ratingByKey.get(c.key)
      if (!r) return []
      return [{ key: c.key, label: c.label, rating: Math.max(0, Math.min(4, Math.round(r.rating))), evidence: prose(r.evidence).slice(0, 400) }]
    })
    return { category, score: rubricScore(criteria.map((c) => c.rating)), criteria, method: LETTER_METHOD[category] }
  }

  const shownCount = requirements.filter((r) => r.shown).length
  const scores: LetterCritiqueResult["scores"] = LETTER_SCORE_CATEGORIES.map((category) => {
    if (category === "requirements_addressed")
      return {
        category,
        score: requirements.length ? Math.round((shownCount / requirements.length) * 100) : null,
        criteria: [],
        method: LETTER_METHOD[category],
      }
    if (category === "keyword_alignment")
      return {
        category,
        score: keywordAlignment(keywords.map((k) => ({ relevance: k.relevance, inResume: k.inLetter }))),
        criteria: [],
        method: LETTER_METHOD[category],
      }
    return rated(category)
  })

  const checks: string[] = []
  const source = [allowedText, ...library.values()].join(" \n ")
  for (const [, p] of paragraphs) {
    const numbers = newNumbers(p.text, source)
    if (numbers.length) checks.push(`Paragraph ${p.number} mentions ${numbers.join(", ")}, which isn't in your library or the job description.`)
  }
  const count = wordCount(letter)
  const length = lengthCheck(count)
  if (length) checks.push(length)

  const requirementIds = new Set([...extraction.essential, ...extraction.preferred, ...extraction.responsibilities].map((r) => r.id))
  return {
    versionNo,
    assessment: prose(output.assessment).slice(0, 2000),
    overall: letterOverallScore(scores),
    scores,
    requirements,
    keywords,
    strengths: output.strengths.map(prose).filter(Boolean).slice(0, 8),
    recommendations: output.recommendations
      .map((r) => {
        const cited = known(r.paragraphs)
        return {
          text: prose(r.text).slice(0, 800),
          evidence: cited.map(quote).slice(0, 3),
          requirements: [...new Set(r.requirements.map(ID))].filter((q) => requirementIds.has(q)),
          paragraphIds: cited.map((b) => paragraphs.get(b)!.id).slice(0, 3),
          sources: libraryMentions(r.text, libraryIds),
        }
      })
      .filter((r) => r.text)
      .slice(0, 12),
    wordCount: count,
    checks,
  }
}
