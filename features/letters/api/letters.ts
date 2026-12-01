"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { isUuid } from "@/lib/ids"
import { createClient } from "@/lib/supabase/client"
import type { Database } from "@/lib/supabase/database.types"
import { unwrap, unwrapMaybe } from "@/lib/supabase/unwrap"

type Tables = Database["public"]["Tables"]
export type LetterRow = Tables["cover_letters"]["Row"]
export type LinkedJob = { id: string; title: string; company: string }

export type LetterListItem = Pick<LetterRow, "id" | "title" | "job_id" | "updated_at" | "created_at"> & {
  jobs: LinkedJob | null
  cover_letter_versions: { count: number }[]
}
export type Letter = LetterRow & { jobs: LinkedJob | null }
export type LetterVersionSummary = Pick<
  Tables["cover_letter_versions"]["Row"],
  "id" | "letter_id" | "version_no" | "note" | "created_at"
>

export const letterKeys = {
  all: ["letters"] as const,
  list: () => [...letterKeys.all, "list"] as const,
  forJob: (jobId: string) => [...letterKeys.all, "job", jobId] as const,
  detail: (id: string) => [...letterKeys.all, "detail", id] as const,
  versions: (id: string) => [...letterKeys.all, "detail", id, "versions"] as const,
}

const LIST_COLUMNS = "id, title, job_id, updated_at, created_at, jobs(id, title, company), cover_letter_versions(count)"

export function useLetters() {
  return useQuery({
    queryKey: letterKeys.list(),
    queryFn: async (): Promise<LetterListItem[]> =>
      unwrap(
        await createClient().from("cover_letters").select(LIST_COLUMNS).order("updated_at", { ascending: false }),
      ) as LetterListItem[],
  })
}

/** Letters written for one job (job detail view). */
export function useJobLetters(jobId: string) {
  return useQuery({
    queryKey: letterKeys.forJob(jobId),
    queryFn: async (): Promise<LetterListItem[]> =>
      unwrap(
        await createClient()
          .from("cover_letters")
          .select(LIST_COLUMNS)
          .eq("job_id", jobId)
          .order("updated_at", { ascending: false }),
      ) as LetterListItem[],
  })
}

export function useLetter(id: string) {
  return useQuery({
    queryKey: letterKeys.detail(id),
    queryFn: async (): Promise<Letter | null> =>
      isUuid(id)
        ? (unwrapMaybe(
            await createClient().from("cover_letters").select("*, jobs(id, title, company)").eq("id", id).maybeSingle(),
          ) as Letter | null)
        : null,
    // The editor keeps its own working copy; don't refetch it from under it.
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  })
}

export function useLetterVersions(letterId: string) {
  return useQuery({
    queryKey: letterKeys.versions(letterId),
    queryFn: async (): Promise<LetterVersionSummary[]> =>
      unwrap(
        await createClient()
          .from("cover_letter_versions")
          .select("id, letter_id, version_no, note, created_at")
          .eq("letter_id", letterId)
          .order("version_no", { ascending: false }),
      ),
  })
}

export async function fetchLetterVersionContent(versionId: string): Promise<unknown> {
  const row = unwrap(await createClient().from("cover_letter_versions").select("content").eq("id", versionId).single())
  return row.content
}

export function useUpdateLetter(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (patch: { title?: string; job_id?: string | null }) =>
      unwrap(
        await createClient().from("cover_letters").update(patch).eq("id", id).select("*, jobs(id, title, company)").single(),
      ) as Letter,
    onSuccess: (letter) => {
      // Keep the editor's copy of the draft; only the metadata changed.
      queryClient.setQueryData<Letter | null>(letterKeys.detail(id), (old) => (old ? { ...old, ...letter, draft: old.draft } : letter))
      queryClient.invalidateQueries({ queryKey: letterKeys.list() })
      queryClient.invalidateQueries({ queryKey: [...letterKeys.all, "job"] })
    },
  })
}

export function useDeleteLetter() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      unwrap(await createClient().from("cover_letters").delete().eq("id", id).select("id"))
    },
    onSuccess: (_d, id) => {
      queryClient.removeQueries({ queryKey: letterKeys.detail(id) })
      queryClient.invalidateQueries({ queryKey: letterKeys.list() })
      queryClient.invalidateQueries({ queryKey: [...letterKeys.all, "job"] })
    },
  })
}

export function useDeleteLetterVersion(letterId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (versionId: string) => {
      unwrap(await createClient().from("cover_letter_versions").delete().eq("id", versionId).select("id"))
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: letterKeys.versions(letterId) })
      queryClient.invalidateQueries({ queryKey: letterKeys.list() })
    },
  })
}
