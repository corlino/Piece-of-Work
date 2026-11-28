"use client"

import { useEffect, useState } from "react"
import { SearchIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"

import type { JobFilters, JobSort } from "../lib/filters"
import { STAGES, isJobStatus } from "../lib/stages"

type BoardToolbarProps = {
  filters: JobFilters
  onChange: (filters: JobFilters) => void
  /** Hide the stage filter on mobile, where tabs pick the stage. */
  showStageFilter: boolean
  resultCount: number
}

/** Search, stage filter and sort (PRD 3.6), all reflected in the URL. */
export function BoardToolbar({ filters, onChange, showStageFilter, resultCount }: BoardToolbarProps) {
  const [q, setQ] = useState(filters.q)
  const [urlQ, setUrlQ] = useState(filters.q)

  // Keep the box in sync when the URL changes (back/forward).
  if (filters.q !== urlQ) {
    setUrlQ(filters.q)
    setQ(filters.q)
  }

  // Debounce typing into the URL.
  useEffect(() => {
    if (q.trim() === filters.q) return
    const t = setTimeout(() => onChange({ ...filters, q: q.trim() }), 250)
    return () => clearTimeout(t)
  }, [q, filters, onChange])

  const filtered = filters.q !== "" || filters.status !== null

  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-end">
      <div className="flex flex-1 flex-col gap-2">
        <Label htmlFor="job-search">Search</Label>
        <div className="relative">
          <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            id="job-search"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Job title or company"
            className="pl-9"
            aria-describedby="job-search-count"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:flex">
        {showStageFilter && (
          <div className="flex flex-col gap-2 md:w-44">
            <Label htmlFor="job-stage">Stage</Label>
            <NativeSelect
              id="job-stage"
              value={filters.status ?? ""}
              onChange={(e) =>
                onChange({ ...filters, status: isJobStatus(e.target.value) ? e.target.value : null })
              }
            >
              <option value="">All stages</option>
              {STAGES.map((s) => (
                <option key={s.status} value={s.status}>
                  {s.label}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}

        <div className="flex flex-col gap-2 md:w-48">
          <Label htmlFor="job-sort">Sort</Label>
          <NativeSelect
            id="job-sort"
            value={filters.sort}
            onChange={(e) => onChange({ ...filters, sort: e.target.value as JobSort })}
          >
            <option value="manual">Board order</option>
            <option value="added">Date added</option>
            <option value="applied">Date applied</option>
          </NativeSelect>
        </div>

        {filtered && (
          <Button
            variant="ghost"
            className="self-end"
            onClick={() => {
              setQ("")
              onChange({ ...filters, q: "", status: null })
            }}
          >
            <XIcon aria-hidden /> Clear
          </Button>
        )}
      </div>

      <p id="job-search-count" className="sr-only" aria-live="polite">
        {filtered ? `${resultCount} ${resultCount === 1 ? "job" : "jobs"} shown` : ""}
      </p>
    </div>
  )
}
