import type { Metadata } from "next"

import { EmptyState } from "@/components/shell/empty-state"
import { PageHeader } from "@/components/shell/page-header"

export const metadata: Metadata = { title: "Master Library" }

export default function LibraryPage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="Resume Soup"
        title="Master Library"
        description="Your full professional record, stored as reusable pieces."
      />
      <EmptyState glyph="ML" title="Your library is empty">
        Experience, skills, education and certifications arrive in milestone M3. 
      </EmptyState>
    </div>
  )
}
