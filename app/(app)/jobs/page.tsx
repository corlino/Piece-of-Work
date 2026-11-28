import type { Metadata } from "next"
import { Suspense } from "react"

import { JobsBoard } from "@/features/jobs/components/jobs-board"

export const metadata: Metadata = { title: "Job Watch" }

export default function JobsPage() {
  // The board reads filters from the URL, which needs a Suspense boundary.
  return (
    <Suspense>
      <JobsBoard />
    </Suspense>
  )
}
