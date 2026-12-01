import type { Metadata } from "next"
import { Suspense } from "react"

import { NewLetterPage } from "@/features/letters/components/new-letter"

export const metadata: Metadata = { title: "New cover letter" }

/** /letters/new?jobId=… */
export default function Page() {
  return (
    <Suspense>
      <NewLetterPage />
    </Suspense>
  )
}
