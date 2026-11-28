import type { Metadata } from "next"
import { Suspense } from "react"

import { JobDetailPage } from "@/features/jobs/components/job-detail-page"

export const metadata: Metadata = { title: "Job details" }

/** Full-page job detail: used on phones and for direct links (TAD 7.1). */
export default function JobPage() {
  return (
    <Suspense>
      <JobDetailPage />
    </Suspense>
  )
}
