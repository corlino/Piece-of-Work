import type { Metadata } from "next"

import { EmptyState } from "@/components/shell/empty-state"
import { PageHeader } from "@/components/shell/page-header"

export const metadata: Metadata = { title: "Resumes" }

export default function ResumesPage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="Resume Soup"
        title="Resumes"
        description="Tailored resumes assembled from your library."
      />
      <EmptyState glyph="RS" title="No resumes yet">
        The resume builder and PDF export arrive in milestone M4.
      </EmptyState>
    </div>
  )
}
