import "server-only"

import { createHash } from "node:crypto"

import type { SupabaseClient } from "@supabase/supabase-js"

import type { LibraryEntry, SkillWithLinks } from "@/features/library/lib/types"
import { readSnapshot, type ResumeSnapshot } from "@/features/resumes/lib/snapshot"
import type { Database, Json } from "@/lib/supabase/database.types"

import { libraryContext, libraryFingerprint, resumeContext } from "../lib/context"
import { fakeCritique, fakeExtraction, fakeRecommendations } from "../lib/fake"
import { createMatcher, DEFAULT_SYNONYMS, libraryText, matchKeywords, resumeText } from "../lib/match"
import {
  analysisResultSchema,
  critiqueOutput,
  extractionOutput,
  recommendationsOutput,
  type AnalysisResult,
  type CritiqueResult,
  type Provider,
} from "../lib/schemas"
import { buildCritique } from "../lib/score"
import { normalizeJobDescription } from "../lib/text"
import { normalizeExtraction, verifyRecommendations } from "../lib/verify"
import { AIError, callAI, usingFakeAI } from "./call-ai"
import {
  CRITIQUE_INSTRUCTIONS,
  critiquePrompt,
  EXTRACT_INSTRUCTIONS,
  extractPrompt,
  PROMPT_VERSION,
  RECOMMEND_INSTRUCTIONS,
  recommendPrompt,
} from "./prompts"

type Supabase = SupabaseClient<Database>

/** Calls one person may start per hour (TAD 9.1). */
export const HOURLY_LIMIT = 30

export class PipelineError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code = "error",
  ) {
    super(message)
  }
}

export type Notice = { provider: Provider; switched: boolean }

function inputHash(jobDescription: string): string {
  return createHash("sha256").update(`${PROMPT_VERSION}\n${jobDescription}`).digest("hex")
}

/** The person's synonym groups; the common pairs are added once (TAD 6.1). */
export async function loadSynonyms(supabase: Supabase): Promise<string[][]> {
  const { data } = await supabase.from("keyword_synonyms").select("terms")
  if (data && data.length > 0) return data.map((r) => r.terms)
  const { data: settings } = await supabase.from("settings").select("synonyms_seeded").maybeSingle()
  if (settings?.synonyms_seeded) return []
  await supabase.from("keyword_synonyms").insert(DEFAULT_SYNONYMS.map((terms) => ({ terms })))
  await supabase.from("settings").upsert({ synonyms_seeded: true })
  return DEFAULT_SYNONYMS
}

async function loadLibrary(supabase: Supabase) {
  const [entries, skills] = await Promise.all([
    supabase
      .from("library_entries")
      .select("*, library_items(*), skill_links(skill_id)")
      .order("start_date", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false }),
    supabase.from("skills").select("*, skill_links(entry_id)").order("name"),
  ])
  if (entries.error || skills.error) throw new PipelineError(500, "Couldn't load your library. Try again.")
  return { entries: entries.data as LibraryEntry[], skills: skills.data as SkillWithLinks[] }
}

async function claim(supabase: Supabase) {
  if (usingFakeAI()) return
  const { data, error } = await supabase.rpc("claim_ai_request", { max_per_hour: HOURLY_LIMIT })
  if (error) throw new PipelineError(500, "Couldn't start the AI request. Try again.")
  if (!data) {
    throw new PipelineError(429, `You've made ${HOURLY_LIMIT} AI requests in the last hour. Try again a little later.`, "rate_limited")
  }
}

export type AnalysisRow = {
  id: string
  job_id: string | null
  provider: Provider
  model: string
  created_at: string
  result: AnalysisResult
}

function readAnalysis(row: { id: string; job_id: string | null; provider: Provider; model: string; created_at: string; result: Json }): AnalysisRow | null {
  const parsed = analysisResultSchema.safeParse(row.result)
  return parsed.success ? { ...row, result: parsed.data } : null
}

/**
 * Analyse a job description for a resume (TAD 3.1, 6.1): extract (cached by
 * text), match keywords in code, recommend from the library, verify.
 * Returns at once, with no AI call, when nothing changed since last time.
 */
export async function analyze(
  supabase: Supabase,
  { resumeId, pastedDescription, refresh }: { resumeId: string; pastedDescription?: string; refresh: boolean },
): Promise<{ analysis: AnalysisRow; notices: Notice[]; warning?: string }> {
  const { data: resume } = await supabase
    .from("resumes")
    .select("id, job_id, draft, jobs(description)")
    .eq("id", resumeId)
    .maybeSingle()
  if (!resume) throw new PipelineError(404, "This resume no longer exists.")
  const snapshot = readSnapshot(resume.draft)
  if (!snapshot) throw new PipelineError(422, "This resume can't be read.")

  const fromJob = resume.jobs?.description?.trim() ? resume.jobs.description : null
  const jobDescription = normalizeJobDescription(pastedDescription ?? fromJob ?? "")
  if (jobDescription.length < 80) {
    throw new PipelineError(400, "Paste the full job description first (at least a few sentences).", "no_description")
  }

  const [{ entries, skills }, synonyms] = await Promise.all([loadLibrary(supabase), loadSynonyms(supabase)])
  const libraryHash = libraryFingerprint(entries, skills)
  const hash = inputHash(jobDescription)
  const jobId = pastedDescription === undefined ? resume.job_id : null

  const { data: cachedRow } = await supabase
    .from("ai_analyses")
    .select("id, job_id, provider, model, created_at, result")
    .eq("input_hash", hash)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle()
  const cached = cachedRow ? readAnalysis(cachedRow) : null

  if (cached && cached.result.libraryHash === libraryHash && cached.result.recommendedBy && !refresh) {
    await supabase.from("resumes").update({ analysis_id: cached.id }).eq("id", resumeId)
    return { analysis: cached, notices: [] }
  }

  await claim(supabase)
  const matcher = createMatcher(synonyms)
  const notices: Notice[] = []

  let extraction = cached?.result.extraction
  let extractedBy = cached?.result.extractedBy
  if (!extraction || !extractedBy) {
    const res = await callAI({
      supabase,
      schema: extractionOutput,
      instructions: EXTRACT_INSTRUCTIONS,
      prompt: extractPrompt(jobDescription),
      fake: () => fakeExtraction(jobDescription),
    })
    notices.push({ provider: res.provider, switched: res.switched })
    extraction = normalizeExtraction(res.output, matcher)
    extractedBy = { provider: res.provider, model: res.model }
  }

  const library = libraryContext(entries, skills, snapshot)
  const keywords = matchKeywords(extraction.keywords, { resume: resumeText(snapshot), library: libraryText(entries, skills) }, matcher)
  const requirementIds = new Set([...extraction.essential, ...extraction.preferred, ...extraction.responsibilities].map((r) => r.id))

  let result: AnalysisResult = {
    jobDescription,
    extraction,
    extractedBy,
    recommendations: [],
    recommendedBy: null,
    libraryHash,
    recommendedAt: null,
    dropped: 0,
  }
  let warning: string | undefined
  const frozenExtraction = extraction
  try {
    const res = await callAI({
      supabase,
      schema: recommendationsOutput,
      instructions: RECOMMEND_INSTRUCTIONS,
      prompt: recommendPrompt(extraction, keywords, library.text, snapshot.sections.map((s) => s.title)),
      fake: () => fakeRecommendations(frozenExtraction, library),
    })
    notices.push({ provider: res.provider, switched: res.switched })
    const verified = verifyRecommendations({
      output: res.output,
      ids: library.ids,
      sources: library.sources,
      requirementIds,
      sections: new Set(snapshot.sections.map((s) => s.type)),
    })
    result = {
      ...result,
      recommendations: verified.recommendations,
      dropped: verified.dropped,
      recommendedBy: { provider: res.provider, model: res.model },
      recommendedAt: new Date().toISOString(),
    }
  } catch (error) {
    if (!(error instanceof AIError)) throw error
    // Keep the extraction (it cost a call); recommendations can be retried.
    warning = `Requirements and keywords are ready, but recommendations failed: ${error.message}`
  }

  const first = notices[0]?.provider ?? extractedBy.provider
  const row = cached
    ? await supabase
        .from("ai_analyses")
        .update({ result: result as unknown as Json, provider: first, model: extractedBy.model })
        .eq("id", cached.id)
        .select("id, job_id, provider, model, created_at, result")
        .single()
    : await supabase
        .from("ai_analyses")
        .insert({ job_id: jobId, input_hash: hash, provider: first, model: extractedBy.model, result: result as unknown as Json })
        .select("id, job_id, provider, model, created_at, result")
        .single()
  if (row.error) throw new PipelineError(500, "Couldn't save the analysis. Try again.")
  await supabase.from("resumes").update({ analysis_id: row.data.id }).eq("id", resumeId)
  return { analysis: { ...row.data, result }, notices, warning }
}

export type CritiqueRow = {
  id: string
  resume_version_id: string
  analysis_id: string | null
  provider: Provider
  model: string
  created_at: string
  result: CritiqueResult
}

/** Critique one saved version against the resume's analysis (TAD 6.1, 6.3). */
export async function critique(
  supabase: Supabase,
  { resumeId, versionNo }: { resumeId: string; versionNo: number },
): Promise<{ critique: CritiqueRow; notices: Notice[] }> {
  const { data: resume } = await supabase.from("resumes").select("id, analysis_id").eq("id", resumeId).maybeSingle()
  if (!resume) throw new PipelineError(404, "This resume no longer exists.")
  if (!resume.analysis_id) throw new PipelineError(400, "Analyze the job description first.", "no_analysis")

  const [{ data: version }, { data: analysisRow }] = await Promise.all([
    supabase.from("resume_versions").select("id, content").eq("resume_id", resumeId).eq("version_no", versionNo).maybeSingle(),
    supabase.from("ai_analyses").select("id, job_id, provider, model, created_at, result").eq("id", resume.analysis_id).maybeSingle(),
  ])
  if (!version) throw new PipelineError(404, `Version ${versionNo} no longer exists.`)
  const analysis = analysisRow ? readAnalysis(analysisRow) : null
  if (!analysis) throw new PipelineError(400, "Analyze the job description again first.", "no_analysis")
  const snapshot: ResumeSnapshot | null = readSnapshot(version.content)
  if (!snapshot) throw new PipelineError(422, "This version can't be read.")

  await claim(supabase)
  const [{ entries, skills }, synonyms] = await Promise.all([loadLibrary(supabase), loadSynonyms(supabase)])
  const resume_ = resumeContext(snapshot)
  const library = libraryContext(entries, skills, snapshot)
  const { extraction } = analysis.result

  const res = await callAI({
    supabase,
    schema: critiqueOutput,
    instructions: CRITIQUE_INSTRUCTIONS,
    prompt: critiquePrompt(extraction, resume_.text, library.text),
    fake: () => fakeCritique(extraction, resume_),
  })
  const result = buildCritique({
    output: res.output,
    extraction,
    snapshot,
    resume: resume_,
    synonyms,
    versionNo,
    library: library.sources,
  })

  const { data, error } = await supabase
    .from("ai_critiques")
    .insert({
      resume_version_id: version.id,
      analysis_id: analysis.id,
      provider: res.provider,
      model: res.model,
      result: result as unknown as Json,
    })
    .select("id, resume_version_id, analysis_id, provider, model, created_at")
    .single()
  if (error) throw new PipelineError(500, "Couldn't save the critique. Try again.")
  return { critique: { ...data, result }, notices: [{ provider: res.provider, switched: res.switched }] }
}
