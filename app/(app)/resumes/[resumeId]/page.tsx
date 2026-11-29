import type { Metadata } from "next"
import { Suspense } from "react"

import { ResumeBuilderPage } from "@/features/resumes/components/resume-builder"

export const metadata: Metadata = { title: "Resume builder" }

/** The builder: editor with library drawer, plus live preview (TAD 7.4). */
export default function Page() {
  return (
    <Suspense>
      <ResumeBuilderPage />
    </Suspense>
  )
}
