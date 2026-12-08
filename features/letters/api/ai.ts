"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { aiKeys, post, type Analysis, type Notice } from "@/features/ai/api/ai"
import type { Provider } from "@/features/ai/lib/schemas"
import { createClient } from "@/lib/supabase/client"
import { unwrap } from "@/lib/supabase/unwrap"

import type { Length, Picks, Tone } from "../lib/ai"
import { letterCritiqueResultSchema, type LetterCritiqueResult } from "../lib/critique"
import type { LetterParagraph, LetterResearch, LetterSnapshot } from "../lib/snapshot"
import { letterKeys, type Letter } from "./letters"

/** Job description analysis for a letter (shared with resumes, and cached by text). */
export function useAnalyzeLetter(letterId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { jobDescription?: string }) =>
      post<{ analysis: Analysis; notices: Notice[]; warning?: string }>("/api/ai/analyze", { letterId, ...input }),
    onSuccess: ({ analysis }) => {
      queryClient.setQueryData(aiKeys.analysis(analysis.id), analysis)
      queryClient.setQueryData<Letter | null>(letterKeys.detail(letterId), (old) => (old ? { ...old, analysis_id: analysis.id } : old))
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: aiKeys.usage() })
      queryClient.invalidateQueries({ queryKey: aiKeys.synonyms() })
    },
  })
}

export type DraftResult = { paragraphs: LetterParagraph[]; warnings: string[]; dropped: number; notices: Notice[] }

export function useDraftLetter(letterId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { picks: Picks; tone: Tone; length: Length; research: LetterResearch }) => post<DraftResult>("/api/ai/letter-draft", { letterId, ...input }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: aiKeys.usage() }),
  })
}

export type RewriteResult = { text: string; sources: string[]; warnings: string[]; notices: Notice[] }

export function useRewriteParagraph(letterId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      draft: LetterSnapshot
      paragraphId: string
      picks: Picks
      tone: Tone
      request: string
      suggestion?: string
      sources?: string[]
    }) =>
      post<RewriteResult>("/api/ai/letter-paragraph", { letterId, ...input }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: aiKeys.usage() }),
  })
}

export type LetterCritique = {
  id: string
  letter_version_id: string
  provider: Provider
  model: string
  created_at: string
  result: LetterCritiqueResult
}

const critiqueKey = (letterId: string) => [...letterKeys.detail(letterId), "critique"] as const

/** The letter's most recent critique, of any of its versions. */
export function useLatestLetterCritique(letterId: string) {
  return useQuery({
    queryKey: critiqueKey(letterId),
    queryFn: async (): Promise<LetterCritique | null> => {
      const rows = unwrap(
        await createClient()
          .from("cover_letter_critiques")
          .select("id, letter_version_id, provider, model, created_at, result, cover_letter_versions!inner(letter_id)")
          .eq("cover_letter_versions.letter_id", letterId)
          .order("created_at", { ascending: false })
          .limit(1),
      )
      const row = rows[0]
      if (!row) return null
      const parsed = letterCritiqueResultSchema.safeParse(row.result)
      if (!parsed.success) return null
      return { id: row.id, letter_version_id: row.letter_version_id, provider: row.provider, model: row.model, created_at: row.created_at, result: parsed.data }
    },
  })
}

export function useCritiqueLetter(letterId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (versionNo: number) => post<{ critique: LetterCritique; notices: Notice[] }>("/api/ai/letter-critique", { letterId, versionNo }),
    onSuccess: ({ critique }) => queryClient.setQueryData(critiqueKey(letterId), critique),
    onSettled: () => queryClient.invalidateQueries({ queryKey: aiKeys.usage() }),
  })
}
