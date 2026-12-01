import type { Metadata } from "next"
import { Suspense } from "react"

import { LibraryPage } from "@/features/library/components/library-page"

export const metadata: Metadata = { title: "Panopticon" }

export default function Page() {
  return (
    <Suspense>
      <LibraryPage />
    </Suspense>
  )
}
