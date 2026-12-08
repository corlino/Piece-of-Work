import { z } from "zod"

import { tokens, type Matcher } from "@/features/ai/lib/match"
import type { AnalysisResult, Extraction } from "@/features/ai/lib/schemas"
import { newNumbers, replaceIds } from "@/features/ai/lib/verify"
import { CATEGORY } from "@/features/library/lib/categories"
import type { LibraryEntry, Skill } from "@/features/library/lib/types"
import { entryFields, libraryItemsInOrder } from "@/features/resumes/lib/build"
import { MAX_TEXT } from "@/features/resumes/lib/snapshot"

import { paragraph } from "./build"
import { PARAGRAPH_ROLES, type LetterParagraph, type LetterResearch } from "./snapshot"

/**
 * The Manifestos AI draft (PRD 8), the parts shared by the browser and the
 * server: what the person picks, the text the model reads, the shapes it
 * answers in and the grounding checks on its answer.
 */

// ---------------------------------------------------------------------------
// Choices
// ---------------------------------------------------------------------------

export const TONES = ["professional", "warm", "confident", "plain"] as const
export type Tone = (typeof TONES)[number]

export const TONE: Record<Tone, { label: string; prompt: string }> = {
  professional: { label: "Professional", prompt: "Professional and courteous; measured, never stiff." },
  warm: { label: "Warm", prompt: "Warm and personable; shows genuine interest in the team and its work." },
  confident: { label: "Confident", prompt: "Confident and direct; leads with results, no hedging, never boastful." },
  plain: { label: "Plain", prompt: "Plain and concise; short sentences, everyday words, no flourishes." },
}

export const LENGTHS = ["short", "standard", "detailed"] as const
export type Length = (typeof LENGTHS)[number]

export const LENGTH: Record<Length, { label: string; words: [number, number]; body: number }> = {
  short: { label: "Short", words: [150, 220], body: 1 },
  standard: { label: "Standard", words: [250, 330], body: 2 },
  detailed: { label: "Detailed", words: [350, 430], body: 3 },
}

export const picksSchema = z.object({
  entryIds: z.array(z.uuid()).max(20),
  itemIds: z.array(z.uuid()).max(30),
  skillIds: z.array(z.uuid()).max(30),
})
export type Picks = z.infer<typeof picksSchema>

export const EMPTY_PICKS: Picks = { entryIds: [], itemIds: [], skillIds: [] }

export const countPicks = (p: Picks) => p.itemIds.length + p.skillIds.length + p.entryIds.length

// ---------------------------------------------------------------------------
// Suggested highlights (code, no AI)
// ---------------------------------------------------------------------------

const WEIGHT = { essential: 3, preferred: 2, supporting: 1 } as const
const MAX_ITEMS = 6
const MAX_PER_ENTRY = 3
const MAX_SKILLS = 8

/**
 * Pre-tick the library points and skills that best fit the job: points that
 * use the job's keywords (essential ones count most) or that the analysis
 * recommended, achievements first on a tie. The person changes the ticks
 * before anything is sent.
 */
export function suggestPicks(result: AnalysisResult, entries: LibraryEntry[], skills: Skill[], matcher: Matcher): Picks {
  const recommendedItems = new Set<string>()
  const recommendedEntries = new Set<string>()
  const recommendedSkills = new Set<string>()
  for (const r of result.recommendations) {
    for (const t of r.targets) {
      if (t.kind === "item") recommendedItems.add(t.itemId)
      if (t.kind === "entry") recommendedEntries.add(t.entryId)
      if (t.kind === "skill") recommendedSkills.add(t.skillId)
    }
  }
  const score = (text: string) => {
    const words = tokens(text)
    return result.extraction.keywords.reduce((n, k) => n + (matcher.matches(k.term, words) ? WEIGHT[k.relevance] : 0), 0)
  }

  const items = entries
    .filter((e) => e.category !== "summary")
    .flatMap((entry) =>
      libraryItemsInOrder(entry).map((item, order) => ({
        entryId: entry.id,
        itemId: item.id,
        order,
        score: score(item.text) + (recommendedItems.has(item.id) ? 4 : 0) + (recommendedEntries.has(entry.id) ? 1 : 0),
        achievement: item.kind === "achievement",
      })),
    )
    .filter((i) => i.score > 0)
    .sort((a, b) => b.score - a.score || Number(b.achievement) - Number(a.achievement) || a.order - b.order)

  const itemIds: string[] = []
  const perEntry = new Map<string, number>()
  for (const i of items) {
    if (itemIds.length >= MAX_ITEMS) break
    const n = perEntry.get(i.entryId) ?? 0
    if (n >= MAX_PER_ENTRY) continue
    perEntry.set(i.entryId, n + 1)
    itemIds.push(i.itemId)
  }

  const skillIds = skills
    .map((s) => ({ id: s.id, score: score(s.name) + (recommendedSkills.has(s.id) ? 3 : 0) }))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_SKILLS)
    .map((s) => s.id)

  // Entries give the model context (role, employer) for the points under them.
  const entryIds = [...new Set([...perEntry.keys(), ...[...recommendedEntries].filter((id) => entries.some((e) => e.id === id))])].slice(0, 6)
  return { entryIds, itemIds, skillIds }
}

// ---------------------------------------------------------------------------
// Company research
// ---------------------------------------------------------------------------

/** How many of the posting's company facts start ticked. */
const SUGGESTED_FACTS = 3

/** The company facts the posting gave, from the job analysis. */
export const postingFacts = (extraction: Extraction | undefined): string[] => (extraction?.company ?? []).map((c) => c.text)

/** The facts the draft uses: the person's ticks, or the posting's first few until they change one. */
export function researchFacts(research: LetterResearch, extraction: Extraction | undefined): string[] {
  return research.facts ?? postingFacts(extraction).slice(0, SUGGESTED_FACTS)
}

/** The <company_research> block: ticked facts, then the person's own reasons. Empty when there's nothing. */
export function researchText(research: LetterResearch, extraction: Extraction | undefined): string {
  const facts = researchFacts(research, extraction).map((f) => `- ${flat(f, 300)}`)
  const angle = research.angle.trim()
  return [facts.length ? `Facts about the company:\n${facts.join("\n")}` : "", angle ? `In the person's own words:\n${angle}` : ""]
    .filter(Boolean)
    .join("\n\n")
}

// ---------------------------------------------------------------------------
// What the model reads
// ---------------------------------------------------------------------------

export type PickedContext = {
  text: string
  /** Short id (E1, I3, S2) to the library row's real id. */
  ids: Map<string, string>
  /** Short id to the words it stands for. */
  sources: Map<string, string>
}

const flat = (text: string, max = 400) => {
  const t = text.replace(/\s+/g, " ").trim()
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

/**
 * Only the picked library content, with short ids. A picked point brings its
 * entry's heading along (role, employer, dates) so it can be placed, but not
 * the entry's other points.
 */
export function pickedContext(entries: LibraryEntry[], skills: Skill[], picks: Picks): PickedContext {
  const ids = new Map<string, string>()
  const sources = new Map<string, string>()
  const lines: string[] = []
  const pickedItems = new Set(picks.itemIds)
  const pickedEntries = new Set(picks.entryIds)
  let e = 0
  let i = 0

  for (const entry of entries) {
    const items = libraryItemsInOrder(entry).filter((item) => pickedItems.has(item.id))
    if (!pickedEntries.has(entry.id) && items.length === 0) continue
    const eid = `E${++e}`
    const f = entryFields(entry)
    ids.set(eid, entry.id)
    const head = [CATEGORY[entry.category].label, f.title, f.organization, f.dates].filter(Boolean).join(" · ")
    sources.set(eid, [f.title, f.organization, f.dates, f.description, f.tools].filter(Boolean).join(" "))
    lines.push(`[${eid}] ${flat(head, 200)}`)
    if (f.description) lines.push(`    ${flat(f.description)}`)
    if (f.tools) lines.push(`    Tools: ${flat(f.tools, 200)}`)
    for (const item of items) {
      const iid = `I${++i}`
      ids.set(iid, item.id)
      sources.set(iid, item.text)
      lines.push(`    [${iid}] (${item.kind}) ${flat(item.text)}`)
    }
  }

  const pickedSkills = skills.filter((s) => picks.skillIds.includes(s.id))
  if (pickedSkills.length) lines.push("Skills:")
  pickedSkills.forEach((skill, n) => {
    const sid = `S${n + 1}`
    ids.set(sid, skill.id)
    sources.set(sid, skill.name)
    lines.push(`  [${sid}] ${flat(skill.name, 80)}`)
  })
  return { text: lines.join("\n"), ids, sources }
}

// ---------------------------------------------------------------------------
// Model answers
// ---------------------------------------------------------------------------

const outputParagraph = z.object({
  role: z.enum(PARAGRAPH_ROLES),
  text: z.string().describe("The paragraph, plain text, no placeholders"),
  cites: z.array(z.string()).describe("Ids of the library lines this paragraph draws on, e.g. I3; empty if none"),
})

export const letterDraftOutput = z.object({
  paragraphs: z.array(outputParagraph).describe("Opening, body paragraphs, closing, in order"),
})
export type LetterDraftOutput = z.infer<typeof letterDraftOutput>

export const paragraphOutput = z.object({
  text: z.string().describe("The rewritten paragraph, plain text"),
  cites: z.array(z.string()).describe("Ids of the library lines it draws on, e.g. I3; empty if none"),
})
export type ParagraphOutput = z.infer<typeof paragraphOutput>

export type CheckedParagraph = { text: string; sources: string[]; dropped: number; warnings: string[] }

/** Placeholders a model sometimes leaves in: [Company], {name}, <Hiring Manager>. */
const PLACEHOLDER = /\[[A-Z][^\]]{0,40}\]|\{[^}]{1,40}\}|<[A-Z][^>]{0,40}>/

/**
 * Check one paragraph in code (TAD 6.1 step 4): citations must be ids that
 * were sent, short ids in the prose become the words they stand for, and any
 * number that appears in neither the cited library text nor the job
 * description is flagged for the person to check.
 */
export function checkParagraph(
  raw: { text: string; cites: string[] },
  context: PickedContext,
  allowedText: string,
): CheckedParagraph {
  const cited = [...new Set(raw.cites.map((c) => c.replace(/[[\]\s]/g, "").toUpperCase()))]
  const known = cited.filter((c) => context.ids.has(c))
  const text = replaceIds(raw.text, context.sources).replace(/\s+\n/g, "\n").trim().slice(0, MAX_TEXT)
  const source = [allowedText, ...context.sources.values()].join(" \n ")
  const warnings: string[] = []
  const numbers = newNumbers(text, source)
  if (numbers.length) warnings.push(`mentions ${numbers.join(", ")}, which isn't in your library or the job description`)
  if (PLACEHOLDER.test(text)) warnings.push("has a placeholder to fill in")
  return { text, sources: known.map((c) => context.ids.get(c)!), dropped: cited.length - known.length, warnings }
}

const ORDER = { opening: 0, body: 1, closing: 2 } as const

/**
 * Turn the model's draft into letter paragraphs: blank ones dropped, at most
 * one opening and one closing, kept in opening–body–closing order.
 */
export function checkDraft(
  output: LetterDraftOutput,
  context: PickedContext,
  allowedText: string,
): { paragraphs: LetterParagraph[]; warnings: string[]; dropped: number } {
  let dropped = 0
  const warnings: string[] = []
  const seen = new Set<string>()
  const kept: { role: LetterParagraph["role"]; checked: CheckedParagraph }[] = []
  for (const p of output.paragraphs.slice(0, 8)) {
    if (!p.text.trim()) continue
    if (p.role !== "body" && seen.has(p.role)) continue
    seen.add(p.role)
    kept.push({ role: p.role, checked: checkParagraph(p, context, allowedText) })
  }
  kept.sort((a, b) => ORDER[a.role] - ORDER[b.role])
  const paragraphs = kept.map(({ role, checked }, n) => {
    dropped += checked.dropped
    for (const w of checked.warnings) warnings.push(`Paragraph ${n + 1} ${w}.`)
    return { ...paragraph(role, checked.text), sources: checked.sources }
  })
  return { paragraphs, warnings, dropped }
}
