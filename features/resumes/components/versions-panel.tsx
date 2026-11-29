"use client"

import { useState } from "react"
import { EyeIcon, FileDownIcon, HistoryIcon, RotateCcwIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { formatDateTime } from "@/features/jobs/lib/dates"

import { fetchVersionContent, useDeleteVersion, useResumeVersions, type ResumeVersionSummary } from "../api/resumes"
import { readSnapshot, type ResumeSnapshot } from "../lib/snapshot"

import { ResumePreview } from "./resume-preview"

/** Saved versions (RS-13). Versions never change; restoring copies one into the draft. */
export function VersionsPanel({ resumeId, onRestore }: { resumeId: string; onRestore: (snapshot: ResumeSnapshot, versionNo: number) => void }) {
  const versions = useResumeVersions(resumeId)
  const [viewing, setViewing] = useState<{ version: ResumeVersionSummary; snapshot: ResumeSnapshot } | null>(null)

  async function load(version: ResumeVersionSummary): Promise<ResumeSnapshot | null> {
    try {
      const snapshot = readSnapshot(await fetchVersionContent(version.id))
      if (!snapshot) toast.error("This version can't be read.")
      return snapshot
    } catch {
      toast.error("Couldn't load that version. Try again.")
      return null
    }
  }

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline">
          <HistoryIcon aria-hidden /> Versions
          {versions.data && versions.data.length > 0 && <span className="text-sm">({versions.data.length})</span>}
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        <SheetHeader className="border-b-2 border-pow-black pr-14">
          <SheetTitle className="font-display text-2xl font-normal uppercase">Saved versions</SheetTitle>
          <SheetDescription className="font-medium text-pow-dark-grey">
            A saved version never changes, even when you edit the draft or your library.
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-3 px-4 pb-8">
          {versions.isPending ? (
            <Skeleton className="h-24" />
          ) : versions.isError ? (
            <p role="alert" className="font-bold">
              Couldn&apos;t load versions.
            </p>
          ) : versions.data.length === 0 ? (
            <p className="border-2 border-dashed border-pow-light-grey p-5 text-sm font-semibold text-pow-muted">
              No saved versions yet. Use Save version to keep a copy you can return to, for example the one you sent.
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {versions.data.map((v) => (
                <li key={v.id} className="flex flex-col gap-3 border-2 border-pow-black bg-pow-white p-4">
                  <div>
                    <p className="font-extrabold">Version {v.version_no}</p>
                    <p className="text-xs font-semibold text-pow-dark-grey">{formatDateTime(v.created_at)}</p>
                    {v.note && <p className="mt-1 text-sm font-medium">{v.note}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        const snapshot = await load(v)
                        if (snapshot) setViewing({ version: v, snapshot })
                      }}
                    >
                      <EyeIcon aria-hidden /> View
                    </Button>
                    <Button size="sm" variant="outline" asChild>
                      <a href={`/api/resumes/${resumeId}/pdf?version=${v.version_no}&download=1`} download>
                        <FileDownIcon aria-hidden /> PDF<span className="sr-only"> of version {v.version_no}</span>
                      </a>
                    </Button>
                    <RestoreVersion
                      version={v}
                      onConfirm={async () => {
                        const snapshot = await load(v)
                        if (snapshot) onRestore(snapshot, v.version_no)
                      }}
                    />
                    <DeleteVersion resumeId={resumeId} version={v} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </SheetContent>

      <Dialog open={viewing !== null} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl font-normal uppercase">
              Version {viewing?.version.version_no}
            </DialogTitle>
            <DialogDescription className="font-medium text-pow-dark-grey">
              Saved {viewing ? formatDateTime(viewing.version.created_at) : ""}. Read only.
            </DialogDescription>
          </DialogHeader>
          {viewing && <ResumePreview snapshot={viewing.snapshot} label={`Version ${viewing.version.version_no} preview`} />}
        </DialogContent>
      </Dialog>
    </Sheet>
  )
}

function RestoreVersion({ version, onConfirm }: { version: ResumeVersionSummary; onConfirm: () => void }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="outline">
          <RotateCcwIcon aria-hidden /> Restore<span className="sr-only"> version {version.version_no}</span>
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Restore version {version.version_no}?</AlertDialogTitle>
          <AlertDialogDescription className="font-medium text-pow-dark-grey">
            Your current draft is replaced with this version. Save the draft as a version first if you want to keep it.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Restore</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function DeleteVersion({ resumeId, version }: { resumeId: string; version: ResumeVersionSummary }) {
  const remove = useDeleteVersion(resumeId)
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="ghost" aria-label={`Delete version ${version.version_no}`}>
          <Trash2Icon aria-hidden />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete version {version.version_no}?</AlertDialogTitle>
          <AlertDialogDescription className="font-medium text-pow-dark-grey">
            This saved copy is removed for good. Your draft and other versions stay.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() =>
              remove.mutateAsync(version.id).then(
                () => toast.success(`Deleted version ${version.version_no}.`),
                () => toast.error("Couldn't delete the version. Try again."),
              )
            }
          >
            Delete version
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
