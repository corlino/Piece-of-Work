import type { Metadata } from "next"
import { Suspense } from "react"

import { LetterEditorPage } from "@/features/letters/components/letter-editor"

export const metadata: Metadata = { title: "Cover letter" }

/** The letter editor, with a live preview. */
export default function Page() {
  return (
    <Suspense>
      <LetterEditorPage />
    </Suspense>
  )
}
