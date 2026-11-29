"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { isUuid } from "@/lib/ids"
import { createClient } from "@/lib/supabase/client"
import type { Database } from "@/lib/supabase/database.types"
import { unwrap, unwrapMaybe } from "@/lib/supabase/unwrap"

type Tables = Database["public"]["Tables"]
export type Profile = Tables["profiles"]["Row"]
export type ResumeRow = Tables["resumes"]["Row"]
export type LinkedJob = { id: string; title: string; company: string }

export type ResumeListItem = Pick<ResumeRow, "id" | "title" | "job_id" | "updated_at" | "created_at"> & {
  jobs: LinkedJob | null
  resume_versions: { count: number }[]
}
export type Resume = ResumeRow & { jobs: LinkedJob | null }
export type ResumeVersionSummary = Pick<
  Tables["resume_versions"]["Row"],
  "id" | "resume_id" | "version_no" | "note" | "created_at"
>

export const resumeKeys = {
  all: ["resumes"] as const,
  list: () => [...resumeKeys.all, "list"] as const,
  forJob: (jobId: string) => [...resumeKeys.all, "job", jobId] as const,
  detail: (id: string) => [...resumeKeys.all, "detail", id] as const,
  versions: (id: string) => [...resumeKeys.all, "detail", id, "versions"] as const,
  version: (versionId: string) => [...resumeKeys.all, "version", versionId] as const,
}

export const profileKey = ["profile"] as const

const LIST_COLUMNS = "id, title, job_id, updated_at, created_at, jobs(id, title, company), resume_versions(count)"

export function useResumes() {
  return useQuery({
    queryKey: resumeKeys.list(),
    queryFn: async (): Promise<ResumeListItem[]> =>
      unwrap(
        await createClient().from("resumes").select(LIST_COLUMNS).order("updated_at", { ascending: false }),
      ) as ResumeListItem[],
  })
}

/** Resumes made for one job (job detail view, PRD 3.4). */
export function useJobResumes(jobId: string) {
  return useQuery({
    queryKey: resumeKeys.forJob(jobId),
    queryFn: async (): Promise<ResumeListItem[]> =>
      unwrap(
        await createClient()
          .from("resumes")
          .select(LIST_COLUMNS)
          .eq("job_id", jobId)
          .order("updated_at", { ascending: false }),
      ) as ResumeListItem[],
  })
}

export function useResume(id: string) {
  return useQuery({
    queryKey: resumeKeys.detail(id),
    queryFn: async (): Promise<Resume | null> =>
      isUuid(id)
        ? (unwrapMaybe(
            await createClient().from("resumes").select("*, jobs(id, title, company)").eq("id", id).maybeSingle(),
          ) as Resume | null)
        : null,
    // The builder keeps its own working copy; don't refetch it from under the editor.
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  })
}

export function useResumeVersions(resumeId: string) {
  return useQuery({
    queryKey: resumeKeys.versions(resumeId),
    queryFn: async (): Promise<ResumeVersionSummary[]> =>
      unwrap(
        await createClient()
          .from("resume_versions")
          .select("id, resume_id, version_no, note, created_at")
          .eq("resume_id", resumeId)
          .order("version_no", { ascending: false }),
      ),
  })
}

export async function fetchVersionContent(versionId: string): Promise<unknown> {
  const row = unwrap(await createClient().from("resume_versions").select("content").eq("id", versionId).single())
  return row.content
}

export function useUpdateResume(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (patch: { title?: string; job_id?: string | null }) =>
      unwrap(
        await createClient().from("resumes").update(patch).eq("id", id).select("*, jobs(id, title, company)").single(),
      ) as Resume,
    onSuccess: (resume) => {
      // Keep the builder's copy of the draft; only the metadata changed.
      queryClient.setQueryData<Resume | null>(resumeKeys.detail(id), (old) => (old ? { ...old, ...resume, draft: old.draft } : resume))
      queryClient.invalidateQueries({ queryKey: resumeKeys.list() })
      queryClient.invalidateQueries({ queryKey: [...resumeKeys.all, "job"] })
    },
  })
}

export function useDeleteResume() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      unwrap(await createClient().from("resumes").delete().eq("id", id).select("id"))
    },
    onSuccess: (_d, id) => {
      queryClient.removeQueries({ queryKey: resumeKeys.detail(id) })
      queryClient.invalidateQueries({ queryKey: resumeKeys.list() })
      queryClient.invalidateQueries({ queryKey: [...resumeKeys.all, "job"] })
    },
  })
}

export function useDeleteVersion(resumeId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (versionId: string) => {
      unwrap(await createClient().from("resume_versions").delete().eq("id", versionId).select("id"))
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: resumeKeys.versions(resumeId) })
      queryClient.invalidateQueries({ queryKey: resumeKeys.list() })
    },
  })
}

export function useProfile() {
  return useQuery({
    queryKey: profileKey,
    queryFn: async (): Promise<Profile | null> =>
      unwrapMaybe(await createClient().from("profiles").select("*").maybeSingle()),
  })
}

export function useSaveProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (profile: Omit<Tables["profiles"]["Insert"], "user_id">) =>
      unwrap(await createClient().from("profiles").upsert(profile).select("*").single()),
    onSuccess: (profile) => queryClient.setQueryData(profileKey, profile),
  })
}
