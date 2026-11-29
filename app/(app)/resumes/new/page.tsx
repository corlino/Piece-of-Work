import type { Metadata } from "next"
import { Suspense } from "react"

import { NewResumePage } from "@/features/resumes/components/new-resume"

export const metadata: Metadata = { title: "New resume" }

/** /resumes/new?jobId=… (TAD 7.1). */
export default function Page() {
  return (
    <Suspense>
      <NewResumePage />
    </Suspense>
  )
}
