"use client"

import { toast } from "sonner"

import { VersionsSheet } from "@/components/editor/versions-sheet"

import { fetchLetterVersionContent, useDeleteLetterVersion, useLetterVersions } from "../api/letters"
import { readLetter, type LetterSnapshot } from "../lib/snapshot"

import { LetterPreview } from "./letter-preview"

/** A letter's saved versions. */
export function LetterVersionsPanel({ letterId, onRestore }: { letterId: string; onRestore: (letter: LetterSnapshot, versionNo: number) => void }) {
  const versions = useLetterVersions(letterId)
  const remove = useDeleteLetterVersion(letterId)
  return (
    <VersionsSheet
      versions={versions}
      remove={remove}
      onRestore={onRestore}
      pdfHref={(n) => `/api/letters/${letterId}/pdf?version=${n}&download=1`}
      preview={(letter, label) => <LetterPreview letter={letter} label={label} />}
      load={async (id) => {
        try {
          const letter = readLetter(await fetchLetterVersionContent(id))
          if (!letter) toast.error("This version can't be read.")
          return letter
        } catch {
          toast.error("Couldn't load that version. Try again.")
          return null
        }
      }}
    />
  )
}
