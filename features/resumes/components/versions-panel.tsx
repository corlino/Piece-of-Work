"use client"

import { toast } from "sonner"

import { VersionsSheet } from "@/components/editor/versions-sheet"

import { fetchVersionContent, useDeleteVersion, useResumeVersions } from "../api/resumes"
import { readSnapshot, type ResumeSnapshot } from "../lib/snapshot"

import { ResumePreview } from "./resume-preview"

/** A resume's saved versions (RS-13). */
export function VersionsPanel({ resumeId, onRestore }: { resumeId: string; onRestore: (snapshot: ResumeSnapshot, versionNo: number) => void }) {
  const versions = useResumeVersions(resumeId)
  const remove = useDeleteVersion(resumeId)
  return (
    <VersionsSheet
      versions={versions}
      remove={remove}
      onRestore={onRestore}
      pdfHref={(n) => `/api/resumes/${resumeId}/pdf?version=${n}&download=1`}
      preview={(snapshot, label) => <ResumePreview snapshot={snapshot} label={label} />}
      load={async (id) => {
        try {
          const snapshot = readSnapshot(await fetchVersionContent(id))
          if (!snapshot) toast.error("This version can't be read.")
          return snapshot
        } catch {
          toast.error("Couldn't load that version. Try again.")
          return null
        }
      }}
    />
  )
}
