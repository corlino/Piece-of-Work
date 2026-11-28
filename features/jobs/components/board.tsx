"use client"

import { useMemo, useState } from "react"
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core"
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { PlusIcon } from "lucide-react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"

import { boardKeyboardCoordinates } from "../lib/board-keyboard"
import { STAGES, STATUS_LABEL, isJobStatus } from "../lib/stages"
import type { Job, JobStatus } from "../lib/types"

import { JobCard } from "./job-card"

type Columns = Record<JobStatus, string[]>

type BoardProps = {
  groups: Record<JobStatus, Job[]>
  /** Only show these stages (the "view one stage" filter). */
  visibleStages: JobStatus[]
  /** Reordering within a column only makes sense in manual sort order. */
  canReorder: boolean
  hrefFor: (job: Job) => string
  onMove: (move: { id: string; status: JobStatus; index?: number }) => void
  onAdd: (status: JobStatus) => void
}

function toColumns(groups: Record<JobStatus, Job[]>): Columns {
  return Object.fromEntries(STAGES.map((s) => [s.status, groups[s.status].map((j) => j.id)])) as Columns
}

function findColumn(columns: Columns, id: UniqueIdentifier): JobStatus | null {
  if (isJobStatus(id)) return id
  for (const stage of STAGES) if (columns[stage.status].includes(String(id))) return stage.status
  return null
}

/**
 * Desktop and tablet board (TAD 7.3): one sortable list per stage. Cards
 * move between columns live while dragging; the move is saved on drop.
 * Pointer, touch and keyboard all work, and every card also has a Move to menu.
 */
export function Board({ groups, visibleStages, canReorder, hrefFor, onMove, onAdd }: BoardProps) {
  const [dragColumns, setDragColumns] = useState<Columns | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)
  const columns = dragColumns ?? toColumns(groups)

  const jobsById = useMemo(() => {
    const map = new Map<string, Job>()
    for (const list of Object.values(groups)) for (const job of list) map.set(job.id, job)
    return map
  }, [groups])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: boardKeyboardCoordinates }),
  )

  const describe = (id: UniqueIdentifier) => {
    const job = jobsById.get(String(id))
    return job ? `${job.title} at ${job.company}` : "Job"
  }

  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${describe(active.id)}.`,
    onDragOver: ({ active, over }) => {
      if (!over) return undefined
      const column = findColumn(columns, over.id)
      return column ? `${describe(active.id)} is over ${STATUS_LABEL[column]}.` : undefined
    },
    onDragEnd: ({ active, over }) => {
      const column = over ? findColumn(columns, over.id) : null
      return column
        ? `${describe(active.id)} moved to ${STATUS_LABEL[column]}.`
        : `${describe(active.id)} dropped.`
    },
    onDragCancel: ({ active }) => `Moving ${describe(active.id)} was cancelled.`,
  }

  function handleDragStart({ active }: DragStartEvent) {
    setActiveId(String(active.id))
    setDragColumns(toColumns(groups))
  }

  function handleDragOver({ active, over }: DragOverEvent) {
    if (!over) return
    setDragColumns((prev) => {
      const cols = prev ?? toColumns(groups)
      const from = findColumn(cols, active.id)
      const to = findColumn(cols, over.id)
      if (!from || !to || from === to) return cols

      const fromItems = cols[from].filter((id) => id !== active.id)
      const toItems = [...cols[to]]
      const overIndex = toItems.indexOf(String(over.id))
      const insertAt = !canReorder || overIndex < 0 ? (canReorder ? toItems.length : 0) : overIndex
      toItems.splice(insertAt, 0, String(active.id))
      return { ...cols, [from]: fromItems, [to]: toItems }
    })
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    const cols = dragColumns ?? toColumns(groups)
    setActiveId(null)
    setDragColumns(null)
    if (!over) return

    const id = String(active.id)
    const job = jobsById.get(id)
    const to = findColumn(cols, over.id)
    if (!job || !to) return

    if (!canReorder) {
      // Sorted by date or filtered: only moving between stages is meaningful.
      if (to !== job.status) onMove({ id, status: to })
      return
    }

    // Cross-column moves already happened in handleDragOver; a drop on a
    // card in the same column reorders within it.
    let finalList = cols[to]
    if (findColumn(cols, id) === to && !isJobStatus(over.id)) {
      const oldIndex = finalList.indexOf(id)
      const newIndex = finalList.indexOf(String(over.id))
      if (oldIndex !== newIndex && newIndex >= 0) finalList = arrayMove(finalList, oldIndex, newIndex)
    }
    const index = Math.max(0, finalList.indexOf(id))

    const original = groups[job.status].map((j) => j.id)
    if (to === job.status && original.indexOf(id) === index) return

    onMove({ id, status: to, index })
  }

  const activeJob = activeId ? jobsById.get(activeId) : undefined
  const stages = STAGES.filter((s) => visibleStages.includes(s.status))

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={() => {
        setActiveId(null)
        setDragColumns(null)
      }}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            "To pick up a job, press Space or Enter on its drag handle. Use the arrow keys to move it between stages, then press Space or Enter to drop it, or Escape to cancel. You can also use the Move to menu on each card.",
        },
      }}
    >
      <div
        role="region"
        aria-label="Job board"
        tabIndex={0}
        className={cn(
          "grid gap-4 overflow-x-auto pb-4 outline-offset-4",
          stages.length === 1 ? "grid-cols-1 lg:max-w-xl" : "auto-cols-[minmax(17rem,1fr)] grid-flow-col",
        )}
      >
        {stages.map((stage) => (
          <BoardColumn
            key={stage.status}
            status={stage.status}
            label={stage.label}
            jobs={columns[stage.status].map((id) => jobsById.get(id)).filter((j): j is Job => Boolean(j))}
            activeId={activeId}
            hrefFor={hrefFor}
            onMove={onMove}
            onAdd={onAdd}
          />
        ))}
      </div>

      <DragOverlay dropAnimation={null}>
        {activeJob ? <JobCard job={activeJob} href={hrefFor(activeJob)} onMove={() => {}} overlay /> : null}
      </DragOverlay>
    </DndContext>
  )
}

function BoardColumn({
  status,
  label,
  jobs,
  activeId,
  hrefFor,
  onMove,
  onAdd,
}: {
  status: JobStatus
  label: string
  jobs: Job[]
  activeId: string | null
  hrefFor: (job: Job) => string
  onMove: BoardProps["onMove"]
  onAdd: BoardProps["onAdd"]
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  const headingId = `column-${status}`

  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        "flex min-h-80 flex-col border-2 border-pow-black bg-pow-white transition-colors",
        isOver && "outline-3 outline-offset-2 outline-pow-red",
      )}
    >
      <header className="flex items-center justify-between gap-2 border-b-2 border-pow-black px-4 py-2">
        <h2
          id={headingId}
          className="flex items-center gap-2 text-xs font-extrabold tracking-widest uppercase"
        >
          {label}
          <span className="border-2 border-pow-black px-1.5 text-[11px]" aria-label={`${jobs.length} jobs`}>
            {jobs.length}
          </span>
        </h2>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => onAdd(status)}
          aria-label={`Add a job to ${label}`}
        >
          <PlusIcon aria-hidden />
        </Button>
      </header>

      <SortableContext id={status} items={jobs.map((j) => j.id)} strategy={verticalListSortingStrategy}>
        <ul ref={setNodeRef} className={cn("flex flex-1 flex-col gap-3 p-3", isOver && "bg-pow-off-white")}>
          {jobs.map((job) => (
            <li key={job.id}>
              <SortableJobCard
                job={job}
                href={hrefFor(job)}
                placeholder={job.id === activeId}
                onMove={(to) => onMove({ id: job.id, status: to })}
              />
            </li>
          ))}
          {jobs.length === 0 && (
            <li className="flex flex-1 items-center justify-center border-2 border-dashed border-pow-light-grey p-4 text-center text-sm font-semibold text-pow-muted">
              Drop a job here
            </li>
          )}
        </ul>
      </SortableContext>
    </section>
  )
}

function SortableJobCard({
  job,
  href,
  placeholder,
  onMove,
}: {
  job: Job
  href: string
  placeholder: boolean
  onMove: (status: JobStatus) => void
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition } = useSortable({
    id: job.id,
  })

  return (
    <JobCard
      ref={setNodeRef}
      job={job}
      href={href}
      onMove={onMove}
      placeholder={placeholder}
      handleAttributes={attributes}
      handleListeners={listeners}
      handleRef={setActivatorNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    />
  )
}
