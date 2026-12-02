"use client"

import { useCallback, useMemo, useState } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { PlusIcon } from "lucide-react"

import { useIsMobile } from "@/hooks/use-media-query"
import { EmptyState } from "@/components/shell/empty-state"
import { PageHeader } from "@/components/shell/page-header"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { JobInbox } from "@/features/inbox/components/job-inbox"

import { planMove, useJobs, useMoveJob, type MoveTarget } from "../api/jobs"
import { filtersToParams, groupJobs, parseFilters, type JobFilters } from "../lib/filters"
import { STAGES, STATUS_LABEL } from "../lib/stages"
import type { Job, JobStatus } from "../lib/types"

import { Board } from "./board"
import { BoardToolbar } from "./board-toolbar"
import { JobDetail } from "./job-detail"
import { JobFormDialog } from "./job-form-dialog"
import { MobileBoard } from "./mobile-board"

/**
 * Job Watch (PRD 3). Filters, sort and the open job live in the URL so they
 * survive reloads and the back button. On desktop a job opens in a side
 * sheet over the board; on phones it opens as its own page.
 */
export function JobsBoard() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const isMobile = useIsMobile()

  const filters = useMemo(() => parseFilters(searchParams), [searchParams])
  const openJobId = searchParams.get("job")

  const { data: jobs, isPending, isError, refetch } = useJobs()
  const move = useMoveJob()

  const [form, setForm] = useState<{ open: boolean; status: JobStatus }>({ open: false, status: "interested" })
  const [mobileStage, setMobileStage] = useState<JobStatus>(filters.status ?? "interested")

  const replaceParams = useCallback(
    (params: URLSearchParams) => {
      const qs = params.toString()
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    },
    [router, pathname]
  )

  const setFilters = useCallback(
    (next: JobFilters) => replaceParams(filtersToParams(next, new URLSearchParams(searchParams))),
    [replaceParams, searchParams]
  )

  const hrefFor = useCallback(
    (job: Job) => {
      if (isMobile) return `/jobs/${job.id}`
      const params = new URLSearchParams(searchParams)
      params.set("job", job.id)
      return `${pathname}?${params}`
    },
    [isMobile, pathname, searchParams]
  )

  function closeDetail() {
    const params = new URLSearchParams(searchParams)
    params.delete("job")
    replaceParams(params)
  }

  function handleMove(target: MoveTarget) {
    move.mutate(planMove(jobs, target))
  }

  const groups = useMemo(() => groupJobs(jobs ?? [], filters), [jobs, filters])
  const visibleStages = filters.status ? [filters.status] : STAGES.map((s) => s.status)
  const shownCount = visibleStages.reduce((n, s) => n + groups[s].length, 0)
  const canReorder = filters.sort === "manual" && filters.q === ""

  const openForm = (status: JobStatus = "interested") => setForm({ open: true, status })

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Job Watch"
        description="Every opportunity, from first look to offer."
        actions={
          <>
            <JobInbox />
            <Button size="lg" onClick={() => openForm(isMobile ? mobileStage : "interested")}>
              <PlusIcon aria-hidden /> Add job
            </Button>
          </>
        }
      />

      {isPending ? (
        <BoardSkeleton />
      ) : isError ? (
        <div role="alert" className="flex flex-col items-start gap-3 border-2 border-pow-black bg-pow-white p-6">
          <p className="font-bold">Couldn&apos;t load your jobs. Check your connection.</p>
          <Button variant="outline" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : jobs.length === 0 ? (
        <EmptyState glyph="JW" title="Nothing on the board yet">
          <p>Add the first job you&apos;re interested in. It lands in Interested, ready to move along.</p>
          <Button className="mt-5" onClick={() => openForm()}>
            <PlusIcon aria-hidden /> Add your first job
          </Button>
        </EmptyState>
      ) : (
        <>
          <BoardToolbar
            filters={filters}
            onChange={setFilters}
            showStageFilter={!isMobile}
            resultCount={shownCount}
          />
          {!canReorder && !isMobile && (
            <p className="text-sm font-semibold text-pow-dark-grey">
              Sorted or searched: drag a card to another stage to move it. Switch to Board order to reorder within a
              stage.
            </p>
          )}
          {isMobile ? (
            <MobileBoard
              groups={groups}
              stage={mobileStage}
              onStageChange={setMobileStage}
              hrefFor={hrefFor}
              onMove={handleMove}
              onAdd={openForm}
            />
          ) : (
            <Board
              groups={groups}
              visibleStages={visibleStages}
              canReorder={canReorder}
              hrefFor={hrefFor}
              onMove={handleMove}
              onAdd={openForm}
            />
          )}
        </>
      )}

      <JobFormDialog
        open={form.open}
        onOpenChange={(open) => setForm((f) => ({ ...f, open }))}
        defaultStatus={form.status}
        onCreated={(job) => isMobile && setMobileStage(job.status)}
      />

      {!isMobile && (
        <Sheet open={Boolean(openJobId)} onOpenChange={(open) => !open && closeDetail()}>
          <SheetContent
            side="right"
            className="w-full overflow-y-auto p-6 data-[side=right]:w-full data-[side=right]:sm:max-w-2xl"
          >
            <SheetTitle className="sr-only">Job details</SheetTitle>
            <SheetDescription className="sr-only">
              Details, notes, contacts and history for this job.
            </SheetDescription>
            {openJobId && <JobDetail key={openJobId} jobId={openJobId} onDeleted={closeDetail} />}
          </SheetContent>
        </Sheet>
      )}
    </div>
  )
}

function BoardSkeleton() {
  return (
    <div className="grid auto-cols-[minmax(17rem,1fr)] grid-flow-col gap-4 overflow-hidden" aria-busy="true">
      <span className="sr-only">Loading your jobs</span>
      {STAGES.map((s) => (
        <div key={s.status} className="flex flex-col gap-3 border-2 border-pow-black bg-pow-white p-3">
          <p aria-hidden className="text-xs font-extrabold tracking-widest uppercase">
            {STATUS_LABEL[s.status]}
          </p>
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ))}
    </div>
  )
}
