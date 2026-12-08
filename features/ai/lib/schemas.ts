import { z } from "zod"

/**
 * Shapes for the AI pipeline (TAD 6). The `*Output` schemas are what the
 * model must return; they stay flat, with every field required, so Gemini
 * and Groq structured output both accept them. The stored results add what
 * the server works out in code (ids, verified citations, scores).
 *
 * Shared by the browser and the server: no React, no Supabase.
 */

export const PROVIDERS = ["gemini", "groq"] as const
export type Provider = (typeof PROVIDERS)[number]

export const RELEVANCE = ["essential", "preferred", "supporting"] as const
export type Relevance = (typeof RELEVANCE)[number]

// ---------------------------------------------------------------------------
// 1. Extract (job description only)
// ---------------------------------------------------------------------------

export const extractionOutput = z.object({
  role: z.string().describe("The job title as the posting states it"),
  essential: z.array(z.string()).describe("Mandatory requirements, one per item"),
  preferred: z.array(z.string()).describe("Nice-to-have qualifications, one per item"),
  responsibilities: z.array(z.string()).describe("Main duties and deliverables, one per item"),
  keywords: z
    .array(
      z.object({
        term: z.string().describe("A short term as written in the posting, 1 to 4 words"),
        relevance: z.enum(RELEVANCE),
      }),
    )
    .describe("Technical and industry terms, tools, action verbs and soft skills"),
  company: z
    .array(z.string())
    .describe("What the posting says about the company itself (product, mission, customers, scale, values), one short fact per item; empty if it says nothing"),
})
export type ExtractionOutput = z.infer<typeof extractionOutput>

export const requirementSchema = z.object({
  /** R1… essential, P1… preferred, D1… responsibilities. */
  id: z.string(),
  text: z.string(),
})
export type Requirement = z.infer<typeof requirementSchema>

export const keywordSchema = z.object({ term: z.string(), relevance: z.enum(RELEVANCE) })
export type Keyword = z.infer<typeof keywordSchema>

export const extractionSchema = z.object({
  role: z.string(),
  essential: z.array(requirementSchema),
  preferred: z.array(requirementSchema),
  responsibilities: z.array(requirementSchema),
  keywords: z.array(keywordSchema),
  /** C1… facts about the company from the posting. Missing on analyses made before they were extracted. */
  company: z.array(requirementSchema).optional(),
})
export type Extraction = z.infer<typeof extractionSchema>

// ---------------------------------------------------------------------------
// 2. Recommend (requirements + compact library)
// ---------------------------------------------------------------------------

export const RECOMMENDATION_TYPES = [
  "include_entry",
  "include_item",
  "highlight_skill",
  "reword",
  "work_in_keyword",
  "missing_section",
] as const
export type RecommendationType = (typeof RECOMMENDATION_TYPES)[number]

export const recommendationsOutput = z.object({
  recommendations: z.array(
    z.object({
      type: z.enum(RECOMMENDATION_TYPES),
      cites: z.array(z.string()).describe("Library ids in square brackets, e.g. I3; empty only for missing_section"),
      requirements: z.array(z.string()).describe("Requirement ids this addresses, e.g. R1"),
      keyword: z.string().describe("The keyword for work_in_keyword, otherwise empty"),
      suggestion: z.string().describe("New wording for reword and work_in_keyword, otherwise empty"),
      section: z.string().describe("Section name for missing_section, otherwise empty"),
      reason: z.string().describe("One or two specific sentences"),
    }),
  ),
})
export type RecommendationsOutput = z.infer<typeof recommendationsOutput>

/** What a recommendation points at once its cited id is verified. */
export const targetSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("entry"), entryId: z.uuid() }),
  z.object({ kind: z.literal("item"), entryId: z.uuid(), itemId: z.uuid() }),
  z.object({ kind: z.literal("skill"), skillId: z.uuid() }),
])
export type Target = z.infer<typeof targetSchema>

export const recommendationSchema = z.object({
  id: z.string(),
  type: z.enum(RECOMMENDATION_TYPES),
  targets: z.array(targetSchema),
  requirements: z.array(z.string()),
  keyword: z.string(),
  suggestion: z.string(),
  section: z.string(),
  reason: z.string(),
})
export type Recommendation = z.infer<typeof recommendationSchema>

// ---------------------------------------------------------------------------
// Stored analysis (ai_analyses.result)
// ---------------------------------------------------------------------------

export const analysisResultSchema = z.object({
  jobDescription: z.string(),
  extraction: extractionSchema,
  extractedBy: z.object({ provider: z.enum(PROVIDERS), model: z.string() }),
  recommendations: z.array(recommendationSchema),
  recommendedBy: z.object({ provider: z.enum(PROVIDERS), model: z.string() }).nullable(),
  /** Fingerprint of the library the recommendations were made from. */
  libraryHash: z.string(),
  recommendedAt: z.string().nullable(),
  /** Recommendations dropped by the grounding check (for transparency). */
  dropped: z.number().int().nonnegative(),
})
export type AnalysisResult = z.infer<typeof analysisResultSchema>

// ---------------------------------------------------------------------------
// 3. Critique (resume version + analysis)
// ---------------------------------------------------------------------------

export const RUBRIC_CATEGORIES = [
  "experience_relevance",
  "skills_alignment",
  "achievement_quality",
  "content_clarity",
  "structure",
] as const
export type RubricCategory = (typeof RUBRIC_CATEGORIES)[number]

export const SCORE_CATEGORIES = [
  "requirements_coverage",
  "experience_relevance",
  "keyword_alignment",
  "skills_alignment",
  "achievement_quality",
  "content_clarity",
  "structure",
] as const
export type ScoreCategory = (typeof SCORE_CATEGORIES)[number]

export const critiqueOutput = z.object({
  assessment: z.string().describe("Three to five sentences on how well the resume shows fit for this job"),
  ratings: z.array(
    z.object({
      criterion: z.string().describe("A criterion key from the rubric, e.g. er_role"),
      rating: z.number().int().min(0).max(4),
      evidence: z.string().describe("A short quote from the resume, or what is missing"),
    }),
  ),
  requirements: z.array(
    z.object({
      id: z.string().describe("An essential requirement id, e.g. R1"),
      blocks: z.array(z.string()).describe("Resume block ids that show it, e.g. B4; empty if none"),
    }),
  ),
  strengths: z.array(z.string()),
  recommendations: z.array(
    z.object({
      text: z.string().describe("A specific, actionable change grounded in the resume or library"),
      blocks: z.array(z.string()).describe("Resume block ids it concerns, may be empty"),
      requirements: z.array(z.string()).describe("Requirement ids it addresses, may be empty"),
    }),
  ),
})
export type CritiqueOutput = z.infer<typeof critiqueOutput>

export const critiqueResultSchema = z.object({
  versionNo: z.number().int().positive(),
  assessment: z.string(),
  overall: z.number().int().min(0).max(100),
  scores: z.array(
    z.object({
      category: z.enum(SCORE_CATEGORIES),
      score: z.number().int().min(0).max(100).nullable(),
      criteria: z.array(
        z.object({ key: z.string(), label: z.string(), rating: z.number().int().min(0).max(4), evidence: z.string() }),
      ),
      /** How this score was worked out, in plain words (AI-10). */
      method: z.string(),
    }),
  ),
  requirements: z.array(z.object({ id: z.string(), text: z.string(), shown: z.boolean(), evidence: z.array(z.string()) })),
  keywords: z.array(z.object({ term: z.string(), relevance: z.enum(RELEVANCE), inResume: z.boolean() })),
  strengths: z.array(z.string()),
  recommendations: z.array(z.object({ text: z.string(), evidence: z.array(z.string()), requirements: z.array(z.string()) })),
})
export type CritiqueResult = z.infer<typeof critiqueResultSchema>
