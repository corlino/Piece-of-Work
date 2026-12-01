"use client"

import Link from "next/link"
import { BriefcaseIcon, FileDownIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"

import { DownloadLink } from "@/components/editor/download-link"
import { EmptyState } from "@/components/shell/empty-state"
import { PageHeader } from "@/components/shell/page-header"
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
import { Skeleton } from "@/components/ui/skeleton"
import { formatDateTime } from "@/features/jobs/lib/dates"

import { useDeleteResume, useResumes, type ResumeListItem } from "../api/resumes"

/** /resumes: every resume, newest first (RS-06). */
export function ResumesPage() {
  const resumes = useResumes()
  const newButton = (
    <Button asChild>
      <Link href="/resumes/new">
        <PlusIcon aria-hidden /> New resume
      </Link>
    </Button>
  )

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Resume Soup"
        description="Tailored resumes assembled from your library. Editing the library never changes them."
        actions={resumes.data && resumes.data.length > 0 ? newButton : undefined}
      />
      {resumes.isPending ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" role="status" aria-busy="true" aria-label="Loading resumes">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </div>
      ) : resumes.isError ? (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="font-bold">Couldn&apos;t load your resumes.</p>
          <Button variant="outline" onClick={() => resumes.refetch()}>
            Try again
          </Button>
        </div>
      ) : resumes.data.length === 0 ? (
        <EmptyState glyph="RS" title="No resumes yet">
          <p>
            Start one here, or from a job in Job Watch so it&apos;s linked to that opportunity. You pick the experience,
            points and skills from your library in Panopticon, then export an A4 PDF.
          </p>
          <div className="mt-5">{newButton}</div>
        </EmptyState>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {resumes.data.map((r) => (
            <li key={r.id} className="flex">
              <ResumeCard resume={r} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function ResumeCard({ resume }: { resume: ResumeListItem }) {
  const versions = resume.resume_versions[0]?.count ?? 0
  return (
    <article className="relative flex w-full flex-col gap-3 border-2 border-pow-black bg-pow-white p-5 transition-[translate,box-shadow] focus-within:shadow-brutal hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-brutal">
      <h2 className="text-lg leading-snug font-extrabold break-words">
        <Link href={`/resumes/${resume.id}`} className="outline-none after:absolute after:inset-0 focus-visible:underline">
          {resume.title}
        </Link>
      </h2>
      {resume.jobs ? (
        <p className="flex items-center gap-2 text-sm font-bold">
          <BriefcaseIcon aria-hidden className="size-4 shrink-0" />
          {resume.jobs.title} · {resume.jobs.company}
        </p>
      ) : (
        <p className="text-sm font-semibold text-pow-muted">Standalone resume</p>
      )}
      <p className="text-xs font-semibold text-pow-dark-grey">
        Edited {formatDateTime(resume.updated_at)} · {versions === 0 ? "No saved versions" : versions === 1 ? "1 saved version" : `${versions} saved versions`}
      </p>
      <div className="relative z-10 mt-auto flex gap-2 pt-2">
        <Button size="sm" variant="outline" asChild>
          <DownloadLink href={`/api/resumes/${resume.id}/pdf?download=1`}>
            <FileDownIcon aria-hidden /> PDF<span className="sr-only"> of {resume.title}</span>
          </DownloadLink>
        </Button>
        <DeleteResume resume={resume} />
      </div>
    </article>
  )
}

function DeleteResume({ resume }: { resume: ResumeListItem }) {
  const remove = useDeleteResume()
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="ghost" aria-label={`Delete ${resume.title}`}>
          <Trash2Icon aria-hidden />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {resume.title}?</AlertDialogTitle>
          <AlertDialogDescription className="font-medium text-pow-dark-grey">
            The resume and all its saved versions are removed for good. Panopticon and your jobs aren&apos;t
            affected.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() =>
              // mutateAsync: the card unmounts once the list refreshes.
              remove.mutateAsync(resume.id).then(
                () => toast.success(`Deleted ${resume.title}.`),
                () => toast.error("Couldn't delete the resume. Try again."),
              )
            }
          >
            Delete resume
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
