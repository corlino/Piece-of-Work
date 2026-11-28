import { isJobStatus } from "./stages"
import type { Job, JobStatus } from "./types"

export type JobSort = "manual" | "added" | "applied"

export type JobFilters = {
  q: string
  status: JobStatus | null
  sort: JobSort
}

export const DEFAULT_FILTERS: JobFilters = { q: "", status: null, sort: "manual" }

const SORTS: JobSort[] = ["manual", "added", "applied"]

/** Read filters from the URL query (TAD 7.1: search, filter and sort live in the URL). */
export function parseFilters(params: URLSearchParams): JobFilters {
  const q = params.get("q")?.trim() ?? ""
  const status = params.get("status")
  const sort = params.get("sort") as JobSort | null
  return {
    q,
    status: isJobStatus(status) ? status : null,
    sort: sort && SORTS.includes(sort) ? sort : "manual",
  }
}

/** Write filters back to a query string, leaving out defaults and unrelated keys untouched. */
export function filtersToParams(filters: JobFilters, base?: URLSearchParams): URLSearchParams {
  const params = new URLSearchParams(base)
  setOrDelete(params, "q", filters.q.trim())
  setOrDelete(params, "status", filters.status ?? "")
  setOrDelete(params, "sort", filters.sort === "manual" ? "" : filters.sort)
  return params
}

function setOrDelete(params: URLSearchParams, key: string, value: string) {
  if (value) params.set(key, value)
  else params.delete(key)
}

/** Case- and accent-insensitive match on title or company (PRD 3.6). */
export function matchesSearch(job: Pick<Job, "title" | "company">, q: string) {
  if (!q) return true
  const needle = normalize(q)
  return normalize(job.title).includes(needle) || normalize(job.company).includes(needle)
}

function normalize(s: string) {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
}

/**
 * Order cards within a column. "manual" is the drag order; date sorts are
 * newest first, with undated jobs last.
 */
export function compareJobs(sort: JobSort) {
  return (a: Job, b: Job) => {
    if (sort === "added") return b.created_at.localeCompare(a.created_at)
    if (sort === "applied") {
      if (a.date_applied && b.date_applied) return b.date_applied.localeCompare(a.date_applied)
      if (a.date_applied) return -1
      if (b.date_applied) return 1
      return b.created_at.localeCompare(a.created_at)
    }
    return a.position - b.position
  }
}

/** Group visible jobs by status, filtered and sorted. */
export function groupJobs(jobs: Job[], filters: JobFilters): Record<JobStatus, Job[]> {
  const groups: Record<JobStatus, Job[]> = {
    interested: [],
    applied: [],
    interview: [],
    rejected: [],
    offered: [],
  }
  for (const job of jobs) {
    if (!matchesSearch(job, filters.q)) continue
    groups[job.status].push(job)
  }
  const cmp = compareJobs(filters.sort)
  for (const list of Object.values(groups)) list.sort(cmp)
  return groups
}
