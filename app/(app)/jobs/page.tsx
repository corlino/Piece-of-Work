import type { Metadata } from "next"
import { PlusIcon } from "lucide-react"

import { EmptyState } from "@/components/shell/empty-state"
import { PageHeader } from "@/components/shell/page-header"
import { Button } from "@/components/ui/button"

export const metadata: Metadata = { title: "Job Watch" }

const stages = ["Interested", "Applied", "Interview", "Rejected", "Offered"] as const

export default function JobsPage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="Job Watch"
        title="The board"
        description="Every opportunity, from first look to offer."
        actions={
          <Button size="lg" disabled>
            <PlusIcon aria-hidden /> Add job
          </Button>
        }
      />

      {/* Column skeleton only; the real board (dnd-kit, Move to… menu) lands in M2. */}
      <div
        role="region"
        aria-label="Job board"
        tabIndex={0}
        className="grid auto-cols-[minmax(16rem,1fr)] grid-flow-col gap-4 overflow-x-auto pb-2 outline-offset-4"
      >
        {stages.map((stage) => (
          <section
            key={stage}
            aria-label={stage}
            className="flex min-h-64 flex-col border-2 border-pow-black bg-pow-white"
          >
            <h2 className="flex items-center justify-between border-b-2 border-pow-black px-4 py-3 text-xs font-extrabold tracking-widest uppercase">
              {stage}
              <span className="border-2 border-pow-black px-1.5 text-[11px]">0</span>
            </h2>
            <div className="m-3 flex flex-1 items-center justify-center border-2 border-dashed border-pow-light-grey p-4 text-center text-sm font-semibold text-pow-muted">
              No jobs yet
            </div>
          </section>
        ))}
      </div>

      <EmptyState glyph="JW" title="Nothing on the board yet">
        Adding jobs arrives in milestone M2, once sign-in and the database are connected.
      </EmptyState>
    </div>
  )
}
