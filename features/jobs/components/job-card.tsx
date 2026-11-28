"use client"

import Link from "next/link"
import { CalendarIcon, ClockIcon, GripVerticalIcon, MapPinIcon } from "lucide-react"
import { cn } from "cn"
import type { DraggableAttributes, DraggableSyntheticListeners } from "@dnd-kit/core"

import { Badge } from "@/components/ui/badge"

import { deadlineReminder, formatDate } from "../lib/dates"
import { STATUS_BADGE, STATUS_LABEL } from "../lib/stages"
import type { Job, JobStatus } from "../lib/types"

import { MoveToMenu } from "./move-to-menu"


type JobCardProps = {
  job: Job
  href: string
  onMove: (status: JobStatus) => void
  /** Drag handle wiring from useSortable; omit for a card that can't be dragged. */
  handleAttributes?: DraggableAttributes
  handleListeners?: DraggableSyntheticListeners
  handleRef?: (el: HTMLElement | null) => void
  /** The copy that follows the pointer while dragging. */
  overlay?: boolean
  /** The placeholder left in the column while dragging. */
  placeholder?: boolean
  style?: React.CSSProperties
  ref?: React.Ref<HTMLElement>
}

/**
 * Job card (PRD 3.4, style guide 8.1): title, company, location, status,
 * date added or applied, and deadline reminders. The title link covers the
 * whole card; the drag handle and Move to menu sit above it.
 */
export function JobCard({
  job,
  href,
  onMove,
  handleAttributes,
  handleListeners,
  handleRef,
  overlay,
  placeholder,
  style,
  ref,
}: JobCardProps) {
  const reminder = deadlineReminder(job)
  const dateLine = job.date_applied
    ? `Applied ${formatDate(job.date_applied)}`
    : `Added ${formatDate(job.date_discovered ?? job.created_at.slice(0, 10))}`

  // Pointer listeners go on the whole card so it can be picked up anywhere;
  // keyboard dragging starts only from the handle.
  const { onKeyDown, ...pointerListeners } = handleListeners ?? {}

  return (
    <article
      ref={ref}
      style={style}
      {...pointerListeners}
      className={cn(
        "group/card relative flex touch-manipulation flex-col gap-2 border-2 border-pow-black bg-pow-white p-4 transition-[box-shadow,translate]",
        "focus-within:shadow-brutal hover:-translate-x-px hover:-translate-y-px hover:shadow-brutal",
        overlay && "rotate-1 cursor-grabbing opacity-95 shadow-brutal-lg",
        placeholder && "border-dashed opacity-40",
      )}
    >
      <div className="flex items-start gap-2">
        {handleRef && (
          <button
            type="button"
            ref={handleRef}
            {...handleAttributes}
            onKeyDown={onKeyDown as React.KeyboardEventHandler | undefined}
            aria-label={`Drag ${job.title} at ${job.company}`}
            className="relative z-10 -ml-2 flex h-8 w-6 shrink-0 cursor-grab items-center justify-center outline-offset-2 hover:bg-pow-off-white active:cursor-grabbing"
          >
            <GripVerticalIcon aria-hidden className="size-4" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="text-base leading-snug font-extrabold">
            <Link
              href={href}
              scroll={false}
              draggable={false}
              className="outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline focus-visible:decoration-2 focus-visible:underline-offset-4"
            >
              {job.title}
            </Link>
          </h3>
          <p className="truncate text-sm font-semibold">{job.company}</p>
        </div>
        {!overlay && <MoveToMenu job={job} onMove={onMove} />}
      </div>

      <div className="flex flex-col gap-1 text-xs font-semibold text-pow-dark-grey">
        {job.location && (
          <span className="flex items-center gap-1.5">
            <MapPinIcon aria-hidden className="size-3.5" />
            {job.location}
          </span>
        )}
        <span className="flex items-center gap-1.5">
          <CalendarIcon aria-hidden className="size-3.5" />
          {dateLine}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={STATUS_BADGE[job.status]}>{STATUS_LABEL[job.status]}</Badge>
        {reminder && (
          <Badge variant={reminder.urgent ? "default" : "outline"}>
            <ClockIcon aria-hidden />
            {reminder.label}
          </Badge>
        )}
      </div>
    </article>
  )
}
