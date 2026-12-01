"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"

import { aiKeys, post, type Analysis, type Notice } from "@/features/ai/api/ai"

import type { Length, Picks, Tone } from "../lib/ai"
import type { LetterParagraph, LetterSnapshot } from "../lib/snapshot"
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
    mutationFn: (input: { picks: Picks; tone: Tone; length: Length }) => post<DraftResult>("/api/ai/letter-draft", { letterId, ...input }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: aiKeys.usage() }),
  })
}

export type RewriteResult = { text: string; sources: string[]; warnings: string[]; notices: Notice[] }

export function useRewriteParagraph(letterId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { draft: LetterSnapshot; paragraphId: string; picks: Picks; tone: Tone; request: string }) =>
      post<RewriteResult>("/api/ai/letter-paragraph", { letterId, ...input }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: aiKeys.usage() }),
  })
}
