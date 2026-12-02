"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { post, type Notice } from "@/features/ai/api/ai"
import { jobKeys } from "@/features/jobs/api/keys"
import { byPosition, topPosition } from "@/features/jobs/lib/positions"
import type { Job } from "@/features/jobs/lib/types"
import { createClient } from "@/lib/supabase/client"
import { unwrap, unwrapMaybe } from "@/lib/supabase/unwrap"

import { combineDetails, NO_DETAILS, type JobDetails } from "../lib/details"
import { companyKey } from "../lib/filter"
import type { InboxBoard, InboxCompany, InboxItem, InboxSettings, InboxSettingsUpdate } from "../lib/types"

export const inboxKeys = {
  all: ["inbox"] as const,
  settings: () => [...inboxKeys.all, "settings"] as const,
  companies: () => [...inboxKeys.all, "companies"] as const,
  items: () => [...inboxKeys.all, "items"] as const,
}

export function useInboxSettings() {
  return useQuery({
    queryKey: inboxKeys.settings(),
    queryFn: async (): Promise<InboxSettings | null> =>
      unwrapMaybe(await createClient().from("inbox_settings").select("*").maybeSingle()),
  })
}

export function useSaveInboxSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (values: InboxSettingsUpdate) =>
      unwrap(await createClient().from("inbox_settings").upsert(values).select().single()),
    onSuccess: (row) => queryClient.setQueryData(inboxKeys.settings(), row),
  })
}

export function useInboxCompanies() {
  return useQuery({
    queryKey: inboxKeys.companies(),
    queryFn: async (): Promise<InboxCompany[]> =>
      unwrap(await createClient().from("inbox_companies").select("*").order("name")),
  })
}

export function useAddCompany() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (values: { board: InboxBoard; slug: string; name: string }) =>
      unwrap(await createClient().from("inbox_companies").insert(values).select().single()),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inboxKeys.companies() }),
  })
}

export function useRemoveCompany() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await createClient().from("inbox_companies").delete().eq("id", id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inboxKeys.companies() }),
  })
}

/** New postings, best fit first (unscored after scored), then newest. */
export function useInboxItems(enabled = true) {
  return useQuery({
    queryKey: inboxKeys.items(),
    enabled,
    queryFn: async (): Promise<InboxItem[]> =>
      unwrap(
        await createClient()
          .from("inbox_items")
          .select("*")
          .eq("status", "new")
          .order("fit", { ascending: false, nullsFirst: false })
          .order("posted_at", { ascending: false, nullsFirst: false })
          .limit(200),
      ),
  })
}

const dropItems = (items: InboxItem[] | undefined, gone: (i: InboxItem) => boolean) => items?.filter((i) => !gone(i))

export function useDismissItem() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await createClient().from("inbox_items").update({ status: "dismissed" }).eq("id", id)
      if (error) throw new Error(error.message)
      return id
    },
    onSuccess: (id) => queryClient.setQueryData<InboxItem[]>(inboxKeys.items(), (items) => dropItems(items, (i) => i.id === id)),
  })
}

/** Add to Interested: a job at the top of the column, filled from the posting. */
export function useAddToInterested() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (item: InboxItem) => {
      const supabase = createClient()
      // The posting's page fills in pay, employment type and so on; without it, the feed's fields still make a job.
      const details = await post<JobDetails>("/api/inbox/details", { itemId: item.id }).catch(() => combineDetails(item, NO_DETAILS, null))
      const jobs = queryClient.getQueryData<Job[]>(jobKeys.list())
      const column = (jobs ?? []).filter((j) => j.status === "interested").sort(byPosition)
      const job = unwrap(
        await supabase
          .from("jobs")
          .insert({
            title: item.title,
            company: item.company,
            location: details.location,
            posting_url: item.url,
            description: details.description,
            salary_range: details.salary,
            employment_type: details.employmentType,
            deadline: details.deadline,
            date_posted: item.posted_at?.slice(0, 10) ?? details.datePosted,
            status: "interested",
            position: topPosition(column),
          })
          .select()
          .single(),
      )
      const { error } = await supabase.from("inbox_items").update({ status: "added", job_id: job.id }).eq("id", item.id)
      if (error) throw new Error(error.message)
      return { job, itemId: item.id }
    },
    onSuccess: ({ job, itemId }) => {
      queryClient.setQueryData<Job[]>(jobKeys.list(), (jobs) => (jobs ? [...jobs, job] : [job]))
      queryClient.invalidateQueries({ queryKey: jobKeys.all })
      queryClient.setQueryData<InboxItem[]>(inboxKeys.items(), (items) => dropItems(items, (i) => i.id === itemId))
    },
  })
}

/** Mute a company: future refreshes skip it and its waiting postings are dismissed. */
export function useMuteCompany() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (company: string) => {
      const supabase = createClient()
      const settings = queryClient.getQueryData<InboxSettings | null>(inboxKeys.settings())
      const muted = settings?.muted_companies ?? []
      if (!muted.some((m) => companyKey(m) === companyKey(company))) {
        const row = unwrap(await supabase.from("inbox_settings").upsert({ muted_companies: [...muted, company] }).select().single())
        queryClient.setQueryData(inboxKeys.settings(), row)
      }
      const items = queryClient.getQueryData<InboxItem[]>(inboxKeys.items()) ?? []
      const ids = items.filter((i) => companyKey(i.company) === companyKey(company)).map((i) => i.id)
      if (ids.length) {
        const { error } = await supabase.from("inbox_items").update({ status: "dismissed" }).in("id", ids)
        if (error) throw new Error(error.message)
      }
      return company
    },
    onSuccess: (company) =>
      queryClient.setQueryData<InboxItem[]>(inboxKeys.items(), (items) => dropItems(items, (i) => companyKey(i.company) === companyKey(company))),
  })
}

export type RefreshResult = { added: number; errors: string[]; skipped?: "disabled" }

export function useRefreshInbox() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => post<RefreshResult>("/api/inbox/refresh", {}),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: inboxKeys.items() })
      queryClient.invalidateQueries({ queryKey: inboxKeys.settings() })
    },
  })
}

export function useScoreInbox() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => post<{ scored: number; more: boolean; notices: Notice[] }>("/api/inbox/score", {}),
    onSuccess: (res) => {
      if (res.scored > 0) queryClient.invalidateQueries({ queryKey: inboxKeys.items() })
      queryClient.invalidateQueries({ queryKey: ["ai", "usage"] })
    },
  })
}
