import type { ResumeSnapshot } from "@/features/resumes/lib/snapshot"

import type { ResumeContext } from "./context"
import { createMatcher, resumeText } from "./match"
import { replaceIds } from "./verify"
import type { CritiqueOutput, CritiqueResult, Extraction, RubricCategory, ScoreCategory } from "./schemas"

/**
 * Scoring (TAD 6.3, PRD 7.4). Two categories are counted in code; the other
 * five come from fixed rubric criteria the model rates 0 to 4 with evidence.
 * The server, not the model, turns ratings into scores, so every number can
 * be explained.
 */

export const CATEGORY_LABEL: Record<ScoreCategory, string> = {
  requirements_coverage: "Requirements Coverage",
  experience_relevance: "Experience Relevance",
  keyword_alignment: "Keyword Alignment",
  skills_alignment: "Skills Alignment",
  achievement_quality: "Achievement Quality",
  content_clarity: "Content Clarity",
  structure: "Structure",
}

/** Requirements Coverage and Experience Relevance weigh most (TAD 6.3). */
export const CATEGORY_WEIGHT: Record<ScoreCategory, number> = {
  requirements_coverage: 3,
  experience_relevance: 3,
  keyword_alignment: 2,
  skills_alignment: 2,
  achievement_quality: 1.5,
  content_clarity: 1,
  structure: 1,
}

export const RUBRIC: Record<RubricCategory, { key: string; label: string }[]> = {
  experience_relevance: [
    { key: "er_role", label: "The selected experience matches the job's main responsibilities" },
    { key: "er_scope", label: "Seniority and scope match what the job asks for" },
    { key: "er_prominence", label: "The most relevant experience is recent and easy to find" },
  ],
  skills_alignment: [
    { key: "sa_required", label: "Required skills and tools appear in the resume" },
    { key: "sa_preferred", label: "Preferred skills appear where the resume supports them" },
    { key: "sa_in_use", label: "Skills are shown in use, not only listed" },
  ],
  achievement_quality: [
    { key: "aq_outcomes", label: "Points describe outcomes, not only duties" },
    { key: "aq_specific", label: "Achievements are specific about scale or results" },
    { key: "aq_relevant", label: "The strongest achievements relate to the job's priorities" },
  ],
  content_clarity: [
    { key: "cc_concise", label: "Points are concise and easy to scan" },
    { key: "cc_verbs", label: "Points lead with clear action verbs" },
    { key: "cc_plain", label: "Wording is plain and free of filler" },
  ],
  structure: [
    { key: "st_order", label: "Sections are in a sensible order for this role" },
    { key: "st_consistent", label: "Headings, dates and punctuation are consistent" },
    { key: "st_length", label: "Length suits the experience shown" },
  ],
}

export const RELEVANCE_WEIGHT = { essential: 3, preferred: 2, supporting: 1 } as const

export const METHOD: Record<ScoreCategory, string> = {
  requirements_coverage:
    "Counted in code: the share of essential requirements that at least one line of the resume shows. Preferred requirements don't count here.",
  keyword_alignment:
    "Counted in code: keywords found in the resume, weighted essential 3, preferred 2, supporting 1. A term counts once however often it appears, so repeating it earns nothing.",
  experience_relevance: "The AI rates each criterion 0 to 4 with evidence; the average is scaled to 100.",
  skills_alignment: "The AI rates each criterion 0 to 4 with evidence; the average is scaled to 100.",
  achievement_quality: "The AI rates each criterion 0 to 4 with evidence; the average is scaled to 100.",
  content_clarity: "The AI rates each criterion 0 to 4 with evidence; the average is scaled to 100.",
  structure: "The AI rates each criterion 0 to 4 with evidence; the average is scaled to 100.",
}

export const OVERALL_METHOD =
  "The overall score is a weighted average: Requirements Coverage and Experience Relevance count 3 times, Keyword and Skills Alignment 2 times, Achievement Quality 1.5 times, Content Clarity and Structure once."

export function keywordAlignment(keywords: { relevance: keyof typeof RELEVANCE_WEIGHT; inResume: boolean }[]): number | null {
  const total = keywords.reduce((sum, k) => sum + RELEVANCE_WEIGHT[k.relevance], 0)
  if (total === 0) return null
  const found = keywords.reduce((sum, k) => sum + (k.inResume ? RELEVANCE_WEIGHT[k.relevance] : 0), 0)
  return Math.round((found / total) * 100)
}

export function rubricScore(ratings: number[]): number | null {
  if (ratings.length === 0) return null
  return Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length / 4) * 100)
}

export function overallScore(scores: { category: ScoreCategory; score: number | null }[]): number {
  let total = 0
  let weight = 0
  for (const s of scores) {
    if (s.score === null) continue
    total += s.score * CATEGORY_WEIGHT[s.category]
    weight += CATEGORY_WEIGHT[s.category]
  }
  return weight === 0 ? 0 : Math.round(total / weight)
}

const ID = (s: string) => s.replace(/[[\]\s]/g, "").toUpperCase()

/** Turn the model's ratings and citations into the stored, explainable critique. */
export function buildCritique({
  output,
  extraction,
  snapshot,
  resume,
  synonyms,
  versionNo,
  library = new Map(),
}: {
  output: CritiqueOutput
  extraction: Extraction
  snapshot: ResumeSnapshot
  resume: ResumeContext
  synonyms: string[][]
  versionNo: number
  /** Library ids (E2, I14, S3) and their text, from libraryContext().sources. */
  library?: Map<string, string>
}): CritiqueResult {
  const labels = new Map([...library, ...resume.blocks])
  const prose = (s: string) => replaceIds(s, labels)
  const matcher = createMatcher(synonyms)
  const words = resumeText(snapshot)
  const keywords = extraction.keywords.map((k) => ({ ...k, inResume: matcher.matches(k.term, words) }))

  const cited = new Map<string, string[]>()
  for (const r of output.requirements) {
    const blocks = [...new Set(r.blocks.map(ID))].filter((b) => resume.blocks.has(b))
    cited.set(ID(r.id), blocks)
  }
  const requirements = extraction.essential.map((q) => {
    const blocks = cited.get(q.id) ?? []
    return { id: q.id, text: q.text, shown: blocks.length > 0, evidence: blocks.map((b) => resume.blocks.get(b)!).slice(0, 3) }
  })

  const ratingByKey = new Map(output.ratings.map((r) => [r.criterion.trim().toLowerCase(), r]))
  const rubric = (Object.keys(RUBRIC) as RubricCategory[]).map((category) => {
    const criteria = RUBRIC[category].flatMap((c) => {
      const r = ratingByKey.get(c.key)
      if (!r) return []
      return [{ key: c.key, label: c.label, rating: Math.max(0, Math.min(4, Math.round(r.rating))), evidence: prose(r.evidence).slice(0, 400) }]
    })
    return { category, score: rubricScore(criteria.map((c) => c.rating)), criteria, method: METHOD[category] }
  })

  const shownCount = requirements.filter((r) => r.shown).length
  const scores: CritiqueResult["scores"] = [
    {
      category: "requirements_coverage",
      score: requirements.length ? Math.round((shownCount / requirements.length) * 100) : null,
      criteria: [],
      method: METHOD.requirements_coverage,
    },
    rubric.find((r) => r.category === "experience_relevance")!,
    { category: "keyword_alignment", score: keywordAlignment(keywords), criteria: [], method: METHOD.keyword_alignment },
    ...rubric.filter((r) => r.category !== "experience_relevance"),
  ]

  const requirementIds = new Set([...extraction.essential, ...extraction.preferred, ...extraction.responsibilities].map((r) => r.id))
  return {
    versionNo,
    assessment: prose(output.assessment).slice(0, 2000),
    overall: overallScore(scores),
    scores,
    requirements,
    keywords,
    strengths: output.strengths.map(prose).filter(Boolean).slice(0, 8),
    recommendations: output.recommendations
      .map((r) => ({
        text: prose(r.text).slice(0, 800),
        evidence: [...new Set(r.blocks.map(ID))].filter((b) => resume.blocks.has(b)).map((b) => resume.blocks.get(b)!).slice(0, 3),
        requirements: [...new Set(r.requirements.map(ID))].filter((q) => requirementIds.has(q)),
      }))
      .filter((r) => r.text)
      .slice(0, 12),
  }
}
