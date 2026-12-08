import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"

import { createMatcher } from "@/features/ai/lib/match"
import type { Provider } from "@/features/ai/lib/schemas"
import { callAI } from "@/features/ai/server/call-ai"
import { claim, loadLibrary, loadSynonyms, PipelineError, readAnalysis, type Notice } from "@/features/ai/server/pipeline"
import { libraryItemsInOrder } from "@/features/resumes/lib/build"
import type { Database, Json } from "@/lib/supabase/database.types"

import { pickedContext, researchText } from "../lib/ai"
import { buildLetterCritique, letterContext, letterCritiqueOutput, type LetterCritiqueResult } from "../lib/critique"
import { fakeLetterCritique } from "../lib/fake"
import { readLetter } from "../lib/snapshot"
import { LETTER_CRITIQUE_INSTRUCTIONS, letterCritiquePrompt } from "./prompts"

type Supabase = SupabaseClient<Database>

export type LetterCritiqueRow = {
  id: string
  letter_version_id: string
  analysis_id: string | null
  provider: Provider
  model: string
  created_at: string
  result: LetterCritiqueResult
}

/** Critique one saved letter version against the letter's analysis (PRD 8, TAD 6.3). */
export async function critiqueLetter(
  supabase: Supabase,
  { letterId, versionNo }: { letterId: string; versionNo: number },
): Promise<{ critique: LetterCritiqueRow; notices: Notice[] }> {
  const { data: letterRow } = await supabase
    .from("cover_letters")
    .select("id, analysis_id, jobs(company)")
    .eq("id", letterId)
    .maybeSingle()
  if (!letterRow) throw new PipelineError(404, "This letter no longer exists.")
  if (!letterRow.analysis_id) throw new PipelineError(400, "Analyze the job description first.", "no_analysis")

  const [{ data: version }, { data: analysisRow }] = await Promise.all([
    supabase.from("cover_letter_versions").select("id, content").eq("letter_id", letterId).eq("version_no", versionNo).maybeSingle(),
    supabase.from("ai_analyses").select("id, job_id, provider, model, created_at, result").eq("id", letterRow.analysis_id).maybeSingle(),
  ])
  if (!version) throw new PipelineError(404, `Version ${versionNo} no longer exists.`)
  const analysis = analysisRow ? readAnalysis(analysisRow) : null
  if (!analysis) throw new PipelineError(400, "Analyze the job description again first.", "no_analysis")
  const letter = readLetter(version.content)
  if (!letter) throw new PipelineError(422, "This version can't be read.")
  const context = letterContext(letter)
  if (context.paragraphs.size === 0) throw new PipelineError(400, "This version has no paragraphs to critique.", "empty")

  await claim(supabase)
  const [{ entries, skills }, synonyms] = await Promise.all([loadLibrary(supabase), loadSynonyms(supabase)])
  // The whole library, so recommendations can point at a better example.
  const library = pickedContext(entries, skills, {
    entryIds: entries.map((e) => e.id),
    itemIds: entries.flatMap((e) => libraryItemsInOrder(e).map((i) => i.id)),
    skillIds: skills.map((s) => s.id),
  })
  const { extraction, jobDescription } = analysis.result
  const company = letter.recipient.company.trim() || letterRow.jobs?.company || ""
  const research = researchText(letter.research, extraction)

  const res = await callAI({
    supabase,
    schema: letterCritiqueOutput,
    instructions: LETTER_CRITIQUE_INSTRUCTIONS,
    prompt: letterCritiquePrompt({ extraction, company, letter: context.text, library: library.text, research }),
    fake: () => fakeLetterCritique(extraction, context, library.sources),
  })
  const h = letter.header
  const result = buildLetterCritique({
    output: res.output,
    extraction,
    letter,
    context,
    matcher: createMatcher(synonyms),
    versionNo,
    library: library.sources,
    libraryIds: library.ids,
    allowedText: [jobDescription, company, extraction.role, research, letter.date, h.phone, h.location, ...h.links.map((l) => l.url)].join("\n"),
  })

  const { data, error } = await supabase
    .from("cover_letter_critiques")
    .insert({
      letter_version_id: version.id,
      analysis_id: analysis.id,
      provider: res.provider,
      model: res.model,
      result: result as unknown as Json,
    })
    .select("id, letter_version_id, analysis_id, provider, model, created_at")
    .single()
  if (error) throw new PipelineError(500, "Couldn't save the critique. Try again.")
  return { critique: { ...data, result }, notices: [{ provider: res.provider, switched: res.switched }] }
}
