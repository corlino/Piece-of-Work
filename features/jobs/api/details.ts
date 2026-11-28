"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { createClient } from "@/lib/supabase/client"
import { unwrap } from "@/lib/supabase/unwrap"

import type { JobContact, JobEvent, JobNote, JobNoteKind } from "../lib/types"

import { jobKeys } from "./keys"

export function useJobNotes(jobId: string) {
  return useQuery({
    queryKey: jobKeys.notes(jobId),
    queryFn: async (): Promise<JobNote[]> =>
      unwrap(
        await createClient()
          .from("job_notes")
          .select("*")
          .eq("job_id", jobId)
          .order("created_at", { ascending: false }),
      ),
  })
}

export function useAddNote(jobId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (note: { kind: JobNoteKind; body: string }) =>
      unwrap(
        await createClient()
          .from("job_notes")
          .insert({ job_id: jobId, ...note })
          .select()
          .single(),
      ),
    onSuccess: (note) =>
      queryClient.setQueryData<JobNote[]>(jobKeys.notes(jobId), (notes) => [note, ...(notes ?? [])]),
  })
}

export function useDeleteNote(jobId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await createClient().from("job_notes").delete().eq("id", id)
      if (error) throw new Error(error.message)
      return id
    },
    onSuccess: (id) =>
      queryClient.setQueryData<JobNote[]>(jobKeys.notes(jobId), (notes) => notes?.filter((n) => n.id !== id)),
  })
}

export function useJobContacts(jobId: string) {
  return useQuery({
    queryKey: jobKeys.contacts(jobId),
    queryFn: async (): Promise<JobContact[]> =>
      unwrap(await createClient().from("job_contacts").select("*").eq("job_id", jobId).order("created_at")),
  })
}

export function useAddContact(jobId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (contact: {
      name: string
      role: string | null
      email: string | null
      phone: string | null
    }) =>
      unwrap(
        await createClient()
          .from("job_contacts")
          .insert({ job_id: jobId, ...contact })
          .select()
          .single(),
      ),
    onSuccess: (contact) =>
      queryClient.setQueryData<JobContact[]>(jobKeys.contacts(jobId), (list) => [...(list ?? []), contact]),
  })
}

export function useDeleteContact(jobId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await createClient().from("job_contacts").delete().eq("id", id)
      if (error) throw new Error(error.message)
      return id
    },
    onSuccess: (id) =>
      queryClient.setQueryData<JobContact[]>(jobKeys.contacts(jobId), (list) =>
        list?.filter((c) => c.id !== id),
      ),
  })
}

export function useJobEvents(jobId: string) {
  return useQuery({
    queryKey: jobKeys.events(jobId),
    queryFn: async (): Promise<JobEvent[]> =>
      unwrap(
        await createClient()
          .from("job_events")
          .select("*")
          .eq("job_id", jobId)
          .order("at", { ascending: false }),
      ),
  })
}
