import type { Metadata } from "next"

import { LettersPage } from "@/features/letters/components/letters-page"

export const metadata: Metadata = { title: "Better Letter" }

export default function Page() {
  return <LettersPage />
}
