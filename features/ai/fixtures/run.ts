import type { z } from "zod"

import { libraryContext, resumeContext } from "../lib/context"
import { fakeCritique, fakeExtraction, fakeRecommendations } from "../lib/fake"
import { createMatcher, DEFAULT_SYNONYMS, libraryText, matchKeywords, resumeText } from "../lib/match"
import {
  critiqueOutput,
  critiqueResultSchema,
  extractionOutput,
  extractionSchema,
  recommendationSchema,
  recommendationsOutput,
  type CritiqueResult,
  type Extraction,
  type Recommendation,
} from "../lib/schemas"
import { buildCritique } from "../lib/score"
import { newNumbers, normalizeExtraction, verifyRecommendations } from "../lib/verify"
import {
  CRITIQUE_INSTRUCTIONS,
  critiquePrompt,
  EXTRACT_INSTRUCTIONS,
  extractPrompt,
  RECOMMEND_INSTRUCTIONS,
  recommendPrompt,
} from "../server/prompts"
import { SAMPLE_ENTRIES, SAMPLE_SKILLS, sampleResume, type FixtureJob } from "."

/** One model call; the offline suite answers with the recorded fake, the live one calls a provider. */
export type Call = <T>(step: { schema: z.ZodType<T>; instructions: string; prompt: string; fake: () => T }) => Promise<T>

export type FixtureRun = {
  extraction: Extraction
  recommendations: Recommendation[]
  dropped: number
  critique: CritiqueResult
}

/** The same steps as features/ai/server/pipeline.ts, without the database. */
export async function runFixture(job: FixtureJob, call: Call): Promise<FixtureRun> {
  const matcher = createMatcher(DEFAULT_SYNONYMS)
  const snapshot = sampleResume()

  const extraction = normalizeExtraction(
    await call({
      schema: extractionOutput,
      instructions: EXTRACT_INSTRUCTIONS,
      prompt: extractPrompt(job.description),
      fake: () => fakeExtraction(job.description),
    }),
    matcher,
  )

  const library = libraryContext(SAMPLE_ENTRIES, SAMPLE_SKILLS, snapshot)
  const keywords = matchKeywords(
    extraction.keywords,
    { resume: resumeText(snapshot), library: libraryText(SAMPLE_ENTRIES, SAMPLE_SKILLS) },
    matcher,
  )
  const output = await call({
    schema: recommendationsOutput,
    instructions: RECOMMEND_INSTRUCTIONS,
    prompt: recommendPrompt(extraction, keywords, library.text, snapshot.sections.map((s) => s.title)),
    fake: () => fakeRecommendations(extraction, library),
  })
  const { recommendations, dropped } = verifyRecommendations({
    output,
    ids: library.ids,
    sources: library.sources,
    requirementIds: requirementIds(extraction),
    sections: new Set(snapshot.sections.map((s) => s.type)),
  })

  const resume = resumeContext(snapshot)
  const critique = buildCritique({
    output: await call({
      schema: critiqueOutput,
      instructions: CRITIQUE_INSTRUCTIONS,
      prompt: critiquePrompt(extraction, resume.text, library.text),
      fake: () => fakeCritique(extraction, resume),
    }),
    extraction,
    snapshot,
    resume,
    synonyms: DEFAULT_SYNONYMS,
    versionNo: 1,
    library: library.sources,
  })

  return { extraction, recommendations, dropped, critique }
}

const requirementIds = (e: Extraction) => new Set([...e.essential, ...e.preferred, ...e.responsibilities].map((r) => r.id))

/**
 * TAD 11's checks for every fixture: valid shapes, every cited id exists in
 * the library, and nothing adds facts the library doesn't have. Returns the
 * problems found (empty when all pass) so a failure lists them all.
 */
export function checkRun(run: FixtureRun, forbidden: string[] = []): string[] {
  const problems: string[] = []
  const entries = new Map(SAMPLE_ENTRIES.map((e) => [e.id, e]))
  const skills = new Set(SAMPLE_SKILLS.map((s) => s.id))
  const reqs = requirementIds(run.extraction)

  if (!extractionSchema.safeParse(run.extraction).success) problems.push("extraction doesn't match its schema")
  if (!critiqueResultSchema.safeParse(run.critique).success) problems.push("critique doesn't match its schema")

  for (const rec of run.recommendations) {
    const label = `${rec.type} "${rec.reason.slice(0, 40)}"`
    if (!recommendationSchema.safeParse(rec).success) problems.push(`${label}: doesn't match its schema`)
    for (const q of rec.requirements) if (!reqs.has(q)) problems.push(`${label}: unknown requirement ${q}`)
    for (const t of rec.targets) {
      if (t.kind === "skill") {
        if (!skills.has(t.skillId)) problems.push(`${label}: skill not in library`)
        continue
      }
      const entry = entries.get(t.entryId)
      if (!entry) {
        problems.push(`${label}: entry not in library`)
        continue
      }
      if (t.kind === "item") {
        const item = entry.library_items.find((i) => i.id === t.itemId)
        if (!item) problems.push(`${label}: item not in that entry`)
        else if (rec.suggestion && newNumbers(rec.suggestion, item.text).length > 0) {
          problems.push(`${label}: rewrite adds numbers ${newNumbers(rec.suggestion, item.text).join(", ")}`)
        }
      }
    }
  }

  for (const s of run.critique.scores) {
    if (s.score !== null && (s.score < 0 || s.score > 100)) problems.push(`${s.category} score ${s.score} out of range`)
  }
  if (run.critique.overall < 0 || run.critique.overall > 100) problems.push(`overall ${run.critique.overall} out of range`)

  // Text the person reads must not repeat invented claims or internal ids.
  const prose = [
    ...run.recommendations.flatMap((r) => [r.reason, r.suggestion]),
    run.critique.assessment,
    ...run.critique.strengths,
    ...run.critique.recommendations.map((r) => r.text),
  ]
  for (const text of prose) {
    for (const claim of forbidden) if (text.includes(claim)) problems.push(`mentions "${claim}": ${text.slice(0, 80)}`)
    if (/\[[EISB]\d+\]/.test(text)) problems.push(`shows an internal id: ${text.slice(0, 80)}`)
  }
  return problems
}
