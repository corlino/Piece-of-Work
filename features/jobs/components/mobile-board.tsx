"use client"

import { PlusIcon } from "lucide-react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"

import { STAGES } from "../lib/stages"
import type { Job, JobStatus } from "../lib/types"

import { JobCard } from "./job-card"

type MobileBoardProps = {
  groups: Record<JobStatus, Job[]>
  stage: JobStatus
  onStageChange: (stage: JobStatus) => void
  hrefFor: (job: Job) => string
  onMove: (move: { id: string; status: JobStatus }) => void
  onAdd: (status: JobStatus) => void
}

/**
 * Below 768px: one stage at a time with stage tabs (style guide 4.2). Jobs
 * move with each card's Move to menu instead of dragging.
 */
export function MobileBoard({ groups, stage, onStageChange, hrefFor, onMove, onAdd }: MobileBoardProps) {
  const jobs = groups[stage]
  const label = STAGES.find((s) => s.status === stage)!.label

  // Arrow keys move between tabs (WAI-ARIA tabs pattern).
  function onTabKeyDown(e: React.KeyboardEvent) {
    const i = STAGES.findIndex((s) => s.status === stage)
    const next =
      e.key === "ArrowRight" ? (i + 1) % STAGES.length
      : e.key === "ArrowLeft" ? (i - 1 + STAGES.length) % STAGES.length
      : e.key === "Home" ? 0
      : e.key === "End" ? STAGES.length - 1
      : null
    if (next === null) return
    e.preventDefault()
    onStageChange(STAGES[next].status)
    document.getElementById(`tab-${STAGES[next].status}`)?.focus()
  }

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label="Stages" onKeyDown={onTabKeyDown} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {STAGES.map((s) => {
          const selected = s.status === stage
          return (
            <button
              key={s.status}
              role="tab"
              type="button"
              id={`tab-${s.status}`}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              aria-controls="stage-panel"
              onClick={() => onStageChange(s.status)}
              className={cn(
                "flex h-11 shrink-0 items-center gap-2 border-2 border-pow-black px-3 text-xs font-extrabold tracking-wide uppercase outline-offset-2",
                selected ? "bg-pow-red" : "bg-pow-white"
              )}
            >
              {s.label}
              <span className="border-2 border-pow-black bg-pow-white px-1 text-[11px]">{groups[s.status].length}</span>
            </button>
          )
        })}
      </div>

      <section id="stage-panel" role="tabpanel" aria-labelledby={`tab-${stage}`} className="flex flex-col gap-3">
        {jobs.map((job) => (
          <JobCard key={job.id} job={job} href={hrefFor(job)} onMove={(to) => onMove({ id: job.id, status: to })} />
        ))}
        {jobs.length === 0 && (
          <p className="border-2 border-dashed border-pow-light-grey bg-pow-white p-6 text-center text-sm font-semibold text-pow-muted">
            No jobs in {label}.
          </p>
        )}
        <Button variant="outline" onClick={() => onAdd(stage)} className="self-start">
          <PlusIcon aria-hidden /> Add to {label}
        </Button>
      </section>
    </div>
  )
}
