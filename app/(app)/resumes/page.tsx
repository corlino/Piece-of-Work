import type { Metadata } from "next"

import { ResumesPage } from "@/features/resumes/components/resumes-page"

export const metadata: Metadata = { title: "Resumes" }

export default function Page() {
  return <ResumesPage />
}
