"use client"

import { ArrowRightLeftIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

import { STAGES } from "../lib/stages"
import type { Job, JobStatus } from "../lib/types"

/**
 * The non-drag way to move a card (PRD 3.5, PL-04). Moves the job to the top
 * of the chosen column.
 */
export function MoveToMenu({ job, onMove }: { job: Job; onMove: (status: JobStatus) => void }) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Move ${job.title} at ${job.company} to another stage`}
          // Keep a press on the menu from starting a drag.
          onPointerDown={(e) => e.stopPropagation()}
          className="relative z-10"
        >
          <ArrowRightLeftIcon aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuLabel className="text-xs font-bold tracking-wide uppercase">Move to</DropdownMenuLabel>
        {STAGES.filter((s) => s.status !== job.status).map((stage) => (
          <DropdownMenuItem
            key={stage.status}
            onSelect={() => onMove(stage.status)}
            className="font-semibold"
          >
            {stage.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
