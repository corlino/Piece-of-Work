import type { Metadata } from "next"
import { Suspense } from "react"

import { EntryEditorPage } from "@/features/library/components/entry-editor"

export const metadata: Metadata = { title: "Panopticon entry" }

/** Edit one library entry and its items, or add a new one at /library/new (TAD 7.1). */
export default function Page() {
  return (
    <Suspense>
      <EntryEditorPage />
    </Suspense>
  )
}
