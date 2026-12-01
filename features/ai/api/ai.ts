"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { resumeKeys, type Resume } from "@/features/resumes/api/resumes"
import { createClient } from "@/lib/supabase/client"
import { unwrap, unwrapMaybe } from "@/lib/supabase/unwrap"

import { pacificDay, quotaState, type QuotaState } from "../lib/quota"
import { analysisResultSchema, critiqueResultSchema, type AnalysisResult, type CritiqueResult, type Provider } from "../lib/schemas"

export const aiKeys = {
  all: ["ai"] as const,
  analysis: (id: string) => [...aiKeys.all, "analysis", id] as const,
  critique: (resumeId: string) => [...aiKeys.all, "critique", resumeId] as const,
  usage: () => [...aiKeys.all, "usage"] as const,
  status: () => [...aiKeys.all, "status"] as const,
  synonyms: () => [...aiKeys.all, "synonyms"] as const,
}

export type Analysis = { id: string; job_id: string | null; provider: Provider; model: string; created_at: string; result: AnalysisResult }
export type Critique = {
  id: string
  resume_version_id: string
  provider: Provider
  model: string
  created_at: string
  result: CritiqueResult
}
export type Notice = { provider: Provider; switched: boolean }

export class AIRequestError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message)
  }
}

export async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new AIRequestError(json.error ?? "Something went wrong. Try again.", json.code ?? "error")
  return json as T
}

export function useAnalysis(analysisId: string | null) {
  return useQuery({
    queryKey: aiKeys.analysis(analysisId ?? "none"),
    enabled: Boolean(analysisId),
    queryFn: async (): Promise<Analysis | null> => {
      const row = unwrapMaybe(
        await createClient()
          .from("ai_analyses")
          .select("id, job_id, provider, model, created_at, result")
          .eq("id", analysisId!)
          .maybeSingle(),
      )
      if (!row) return null
      const parsed = analysisResultSchema.safeParse(row.result)
      return parsed.success ? { ...row, result: parsed.data } : null
    },
  })
}

export function useAnalyze(resumeId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { jobDescription?: string; refresh?: boolean }) =>
      post<{ analysis: Analysis; notices: Notice[]; warning?: string }>("/api/ai/analyze", { resumeId, ...input }),
    onSuccess: ({ analysis }) => {
      queryClient.setQueryData(aiKeys.analysis(analysis.id), analysis)
      queryClient.setQueryData<Resume | null>(resumeKeys.detail(resumeId), (old) => (old ? { ...old, analysis_id: analysis.id } : old))
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: aiKeys.usage() })
      // The first analysis adds the common synonym pairs.
      queryClient.invalidateQueries({ queryKey: aiKeys.synonyms() })
    },
  })
}

/** The newest critique of any version of this resume. */
export function useLatestCritique(resumeId: string) {
  return useQuery({
    queryKey: aiKeys.critique(resumeId),
    queryFn: async (): Promise<Critique | null> => {
      const rows = unwrap(
        await createClient()
          .from("ai_critiques")
          .select("id, resume_version_id, provider, model, created_at, result, resume_versions!inner(resume_id)")
          .eq("resume_versions.resume_id", resumeId)
          .order("created_at", { ascending: false })
          .limit(1),
      )
      const row = rows[0]
      if (!row) return null
      const parsed = critiqueResultSchema.safeParse(row.result)
      if (!parsed.success) return null
      return { id: row.id, resume_version_id: row.resume_version_id, provider: row.provider, model: row.model, created_at: row.created_at, result: parsed.data }
    },
  })
}

export function useCritique(resumeId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (versionNo: number) => post<{ critique: Critique; notices: Notice[] }>("/api/ai/critique", { resumeId, versionNo }),
    onSuccess: ({ critique }) => queryClient.setQueryData(aiKeys.critique(resumeId), critique),
    onSettled: () => queryClient.invalidateQueries({ queryKey: aiKeys.usage() }),
  })
}

/** Today's meter (TAD 6.7). Refreshed after every AI request. */
export function useAIUsage() {
  return useQuery({
    queryKey: aiKeys.usage(),
    queryFn: async (): Promise<QuotaState> => {
      const supabase = createClient()
      const [usage, settings] = await Promise.all([
        supabase.from("ai_usage").select("provider, calls, tokens, exhausted_at").eq("day", pacificDay()),
        supabase.from("settings").select("gemini_daily_limit").maybeSingle(),
      ])
      return quotaState(unwrap(usage), unwrapMaybe(settings)?.gemini_daily_limit ?? 20)
    },
  })
}

/** Which providers have keys on the server (no secrets come back). */
export function useAIStatus() {
  return useQuery({
    queryKey: aiKeys.status(),
    staleTime: Infinity,
    queryFn: async (): Promise<{ providers: Provider[]; models: Record<Provider, string> }> => {
      const res = await fetch("/api/ai/status")
      if (!res.ok) throw new Error("status")
      return res.json()
    },
  })
}

export function useSetDailyLimit() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (limit: number) => unwrap(await createClient().from("settings").upsert({ gemini_daily_limit: limit }).select().single()),
    onSettled: () => queryClient.invalidateQueries({ queryKey: aiKeys.usage() }),
  })
}

export type SynonymGroup = { id: string; terms: string[] }

export function useSynonyms() {
  return useQuery({
    queryKey: aiKeys.synonyms(),
    queryFn: async (): Promise<SynonymGroup[]> =>
      unwrap(await createClient().from("keyword_synonyms").select("id, terms").order("created_at")),
  })
}

export function useSaveSynonyms() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, terms }: { id?: string; terms: string[] }) => {
      const supabase = createClient()
      if (id) return unwrap(await supabase.from("keyword_synonyms").update({ terms }).eq("id", id).select("id, terms").single())
      // Adding a group by hand also counts as having set the list up.
      await supabase.from("settings").upsert({ synonyms_seeded: true })
      return unwrap(await supabase.from("keyword_synonyms").insert({ terms }).select("id, terms").single())
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: aiKeys.synonyms() }),
  })
}

export function useDeleteSynonyms() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const supabase = createClient()
      await supabase.from("settings").upsert({ synonyms_seeded: true })
      unwrap(await supabase.from("keyword_synonyms").delete().eq("id", id))
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: aiKeys.synonyms() }),
  })
}
