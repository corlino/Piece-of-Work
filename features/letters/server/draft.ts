import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"

import { callAI } from "@/features/ai/server/call-ai"
import { claim, loadLibrary, PipelineError, readAnalysis, type AnalysisRow, type Notice } from "@/features/ai/server/pipeline"
import type { Database } from "@/lib/supabase/database.types"

import {
  checkDraft,
  checkParagraph,
  countPicks,
  letterDraftOutput,
  paragraphOutput,
  pickedContext,
  researchText,
  type Length,
  type Picks,
  type Tone,
} from "../lib/ai"
import { printableParagraphs } from "../lib/build"
import { fakeLetterDraft, fakeParagraph } from "../lib/fake"
import { EMPTY_RESEARCH, readLetter, ROLE_LABEL, type LetterParagraph, type LetterResearch, type LetterSnapshot } from "../lib/snapshot"
import { draftInstructions, draftPrompt, rewriteInstructions, rewritePrompt } from "./prompts"

type Supabase = SupabaseClient<Database>

/** Writing reads better a little less deterministic than analysis. */
const WRITING_TEMPERATURE = 0.6

async function loadLetter(supabase: Supabase, letterId: string) {
  const { data: letter } = await supabase
    .from("cover_letters")
    .select("id, analysis_id, draft, jobs(company)")
    .eq("id", letterId)
    .maybeSingle()
  if (!letter) throw new PipelineError(404, "This letter no longer exists.")
  if (!letter.analysis_id) throw new PipelineError(400, "Analyze the job description first.", "no_analysis")
  const { data: row } = await supabase
    .from("ai_analyses")
    .select("id, job_id, provider, model, created_at, result")
    .eq("id", letter.analysis_id)
    .maybeSingle()
  const analysis: AnalysisRow | null = row ? readAnalysis(row) : null
  if (!analysis) throw new PipelineError(400, "Analyze the job description again first.", "no_analysis")
  return { letter, analysis, stored: readLetter(letter.draft) }
}

async function highlights(supabase: Supabase, picks: Picks) {
  if (countPicks(picks) === 0) throw new PipelineError(400, "Tick at least one highlight to write from.", "no_picks")
  const { entries, skills } = await loadLibrary(supabase)
  const context = pickedContext(entries, skills, picks)
  if (context.ids.size === 0) throw new PipelineError(400, "The ticked highlights are no longer in your library.", "no_picks")
  return context
}

const companyOf = (draft: LetterSnapshot | null, job: { company: string } | null) =>
  draft?.recipient.company.trim() || job?.company || ""

/**
 * A first draft from the ticked highlights (PRD 8). Nothing is saved here:
 * the editor puts the paragraphs into the draft, which autosaves.
 */
export async function draftLetter(
  supabase: Supabase,
  {
    letterId,
    picks,
    tone,
    length,
    research,
  }: {
    letterId: string
    picks: Picks
    tone: Tone
    length: Length
    /** Sent by the editor, which may not have autosaved the latest typing yet. */
    research?: LetterResearch
  },
): Promise<{ paragraphs: LetterParagraph[]; warnings: string[]; dropped: number; notices: Notice[] }> {
  const { letter, analysis, stored } = await loadLetter(supabase, letterId)
  const context = await highlights(supabase, picks)
  await claim(supabase)

  const { extraction, jobDescription } = analysis.result
  const company = companyOf(stored, letter.jobs)
  const companyResearch = researchText(research ?? stored?.research ?? EMPTY_RESEARCH, extraction)
  const res = await callAI({
    supabase,
    schema: letterDraftOutput,
    instructions: draftInstructions(tone, length),
    prompt: draftPrompt({ extraction, company, highlights: context.text, jobDescription, research: companyResearch }),
    fake: () => fakeLetterDraft(context, extraction.role, company, length, companyResearch),
    temperature: WRITING_TEMPERATURE,
  })
  // Numbers from the company research (its size, its customers) are allowed too.
  const checked = checkDraft(res.output, context, `${jobDescription}\n${company}\n${extraction.role}\n${companyResearch}`)
  if (checked.paragraphs.length === 0) throw new PipelineError(502, "The AI didn't write any paragraphs. Try again.", "invalid_output")
  return { ...checked, notices: [{ provider: res.provider, switched: res.switched }] }
}

/** Rewrite one paragraph, keeping it consistent with the rest of the letter. */
export async function rewriteParagraph(
  supabase: Supabase,
  {
    letterId,
    draft,
    paragraphId,
    picks,
    tone,
    request,
    suggestion = "",
    sources = [],
  }: {
    letterId: string
    draft: LetterSnapshot
    paragraphId: string
    picks: Picks
    tone: Tone
    request: string
    suggestion?: string
    sources?: string[]
  },
): Promise<{ text: string; sources: string[]; warnings: string[]; notices: Notice[] }> {
  const { letter, analysis } = await loadLetter(supabase, letterId)
  const index = draft.paragraphs.findIndex((p) => p.id === paragraphId)
  if (index < 0) throw new PipelineError(404, "That paragraph is no longer in the letter.")
  const target = draft.paragraphs[index]
  // The paragraph's own sources count as picked, so a rewrite can keep them, and so do
  // the library rows a critique suggestion names. pickedContext only keeps ids it finds.
  const extra = [...target.sources, ...sources]
  const context = await highlights(supabase, {
    ...picks,
    itemIds: [...new Set([...extra, ...picks.itemIds])].slice(0, 40),
    skillIds: [...new Set([...extra, ...picks.skillIds])].slice(0, 40),
    entryIds: [...new Set([...extra, ...picks.entryIds])].slice(0, 30),
  })
  await claim(supabase)

  const { extraction, jobDescription } = analysis.result
  const company = companyOf(draft, letter.jobs)
  const companyResearch = researchText(draft.research, extraction)
  const others = printableParagraphs(draft)
  const letterText = draft.paragraphs
    .map((p, i) => (p.id === paragraphId ? `[${i + 1}] (to rewrite)` : p.text.trim() ? `[${i + 1}] ${p.text.trim()}` : ""))
    .filter(Boolean)
    .join("\n\n")
  const res = await callAI({
    supabase,
    schema: paragraphOutput,
    instructions: rewriteInstructions(tone),
    prompt: rewritePrompt({
      extraction,
      company,
      highlights: context.text,
      research: companyResearch,
      letter: letterText || "(no other paragraphs yet)",
      number: index + 1,
      role: ROLE_LABEL[target.role].toLowerCase(),
      current: target.text,
      request,
      suggestion,
    }),
    fake: () => fakeParagraph(context, target.text, request || suggestion),
    temperature: WRITING_TEMPERATURE,
  })
  // Facts already in the letter (typed by the person) may stay.
  const allowed = [jobDescription, company, extraction.role, companyResearch, request, ...others.map((p) => p.text)].join("\n")
  const checked = checkParagraph(res.output, context, allowed)
  if (!checked.text) throw new PipelineError(502, "The AI didn't write anything. Try again.", "invalid_output")
  return {
    text: checked.text,
    sources: checked.sources,
    warnings: checked.warnings.map((w) => `The new paragraph ${w}.`),
    notices: [{ provider: res.provider, switched: res.switched }],
  }
}
