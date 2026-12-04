import type { Metadata } from "next"

import { LettersPage } from "@/features/letters/components/letters-page"

export const metadata: Metadata = { title: "Manifestos" }

export default function Page() {
  return <LettersPage />
}
