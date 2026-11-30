"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { isUuid } from "@/lib/ids"
import { createClient } from "@/lib/supabase/client"
import { unwrap, unwrapMaybe } from "@/lib/supabase/unwrap"

import { todayIso } from "../lib/dates"
import { byPosition, positionAt, renumber, topPosition } from "../lib/positions"
import type { JobFormOutput } from "../lib/schema"
import { statusChangeExtras } from "../lib/stages"
import type { Job, JobStatus, JobUpdate } from "../lib/types"

import { jobKeys } from "./keys"

async function fetchJobs(): Promise<Job[]> {
  const supabase = createClient()
  return unwrap(await supabase.from("jobs").select("*").order("position"))
}

export function useJobs() {
  return useQuery({ queryKey: jobKeys.list(), queryFn: fetchJobs })
}

export function useJob(id: string) {
  const queryClient = useQueryClient()
  return useQuery({
    queryKey: jobKeys.detail(id),
    queryFn: async (): Promise<Job | null> => {
      if (!isUuid(id)) return null
      const supabase = createClient()
      return unwrapMaybe(await supabase.from("jobs").select("*").eq("id", id).maybeSingle())
    },
    // Show the board's copy instantly when we have it.
    initialData: () => queryClient.getQueryData<Job[]>(jobKeys.list())?.find((j) => j.id === id),
    initialDataUpdatedAt: () => queryClient.getQueryState(jobKeys.list())?.dataUpdatedAt,
  })
}

/** Cards of one column in drag order, from the cached list. */
function columnOf(jobs: Job[] | undefined, status: JobStatus, excludeId?: string) {
  return (jobs ?? []).filter((j) => j.status === status && j.id !== excludeId).sort(byPosition)
}

function patchList(jobs: Job[] | undefined, patches: Map<string, Partial<Job>>): Job[] | undefined {
  return jobs?.map((j) => (patches.has(j.id) ? { ...j, ...patches.get(j.id) } : j))
}

export function useCreateJob() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (values: JobFormOutput) => {
      const supabase = createClient()
      const jobs = queryClient.getQueryData<Job[]>(jobKeys.list())
      const position = topPosition(columnOf(jobs, values.status))
      const extras = statusChangeExtras(
        { status: "interested", date_applied: values.date_applied },
        values.status,
        todayIso(),
      )
      return unwrap(
        await supabase
          .from("jobs")
          .insert({ ...values, ...extras, position })
          .select()
          .single(),
      )
    },
    onSuccess: (job) => {
      queryClient.setQueryData<Job[]>(jobKeys.list(), (jobs) => (jobs ? [...jobs, job] : [job]))
      queryClient.invalidateQueries({ queryKey: jobKeys.all })
    },
  })
}

export function useUpdateJob(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (values: JobFormOutput) => {
      const supabase = createClient()
      const jobs = queryClient.getQueryData<Job[]>(jobKeys.list())
      const current = jobs?.find((j) => j.id === id) ?? queryClient.getQueryData<Job>(jobKeys.detail(id))
      const update: JobUpdate = { ...values }
      // A status change from the form moves the card to the top of its new column.
      if (current && current.status !== values.status) {
        update.position = topPosition(columnOf(jobs, values.status, id))
        Object.assign(
          update,
          statusChangeExtras(
            { status: current.status, date_applied: values.date_applied },
            values.status,
            todayIso(),
          ),
        )
      }
      return unwrap(await supabase.from("jobs").update(update).eq("id", id).select().single())
    },
    onSuccess: (job) => {
      queryClient.setQueryData<Job[]>(jobKeys.list(), (jobs) => jobs?.map((j) => (j.id === job.id ? job : j)))
      queryClient.setQueryData(jobKeys.detail(job.id), job)
      queryClient.invalidateQueries({ queryKey: jobKeys.events(job.id) })
    },
  })
}

export type MoveTarget = {
  id: string
  status: JobStatus
  /** Index in the destination column (cards in drag order, excluding the moving card). Omit for top. */
  index?: number
}

/**
 * Move a card (drag, Move to… menu, or status select). Updates the board
 * immediately, saves in the background, and rolls back with a message if the
 * save fails (TAD 7.3). The status history row is written by a DB trigger.
 */
export function useMoveJob() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (patches: Map<string, Partial<Job>>) => {
      const supabase = createClient()
      await Promise.all(
        [...patches].map(async ([id, patch]) => {
          const { error } = await supabase.from("jobs").update(patch).eq("id", id)
          if (error) throw new Error(error.message)
        }),
      )
    },
    onMutate: async (patches) => {
      await queryClient.cancelQueries({ queryKey: jobKeys.list() })
      const previous = queryClient.getQueryData<Job[]>(jobKeys.list())
      queryClient.setQueryData<Job[]>(jobKeys.list(), (jobs) => patchList(jobs, patches))
      for (const [id, patch] of patches) {
        queryClient.setQueryData<Job>(jobKeys.detail(id), (job) => (job ? { ...job, ...patch } : job))
      }
      return { previous }
    },
    onError: (_err, patches, context) => {
      if (context?.previous) queryClient.setQueryData(jobKeys.list(), context.previous)
      for (const id of patches.keys()) queryClient.invalidateQueries({ queryKey: jobKeys.detail(id) })
      toast.error("Couldn't move the job. Your board has been put back.")
    },
    onSettled: (_data, _err, patches) => {
      queryClient.invalidateQueries({ queryKey: jobKeys.list() })
      for (const id of patches.keys()) queryClient.invalidateQueries({ queryKey: jobKeys.events(id) })
    },
  })
}

/** Work out the row updates for a move, renumbering the column if it has run out of room. */
export function planMove(jobs: Job[] | undefined, target: MoveTarget): Map<string, Partial<Job>> {
  const patches = new Map<string, Partial<Job>>()
  const job = jobs?.find((j) => j.id === target.id)
  if (!job) return patches

  let column = columnOf(jobs, target.status, target.id)
  const index = Math.max(0, Math.min(target.index ?? 0, column.length))
  let position = positionAt(column, index)

  if (position === null) {
    column = renumber(column)
    for (const card of column) patches.set(card.id, { position: card.position })
    position = positionAt(column, index)!
  }

  patches.set(job.id, {
    status: target.status,
    position,
    ...statusChangeExtras(job, target.status, todayIso()),
  })
  return patches
}

export function useDeleteJob() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const supabase = createClient()
      const { error } = await supabase.from("jobs").delete().eq("id", id)
      if (error) throw new Error(error.message)
      return id
    },
    onSuccess: (id) => {
      queryClient.setQueryData<Job[]>(jobKeys.list(), (jobs) => jobs?.filter((j) => j.id !== id))
      queryClient.removeQueries({ queryKey: jobKeys.detail(id) })
      // Its resumes are kept but unlinked.
      queryClient.invalidateQueries({ queryKey: ["resumes"] })
    },
  })
}
