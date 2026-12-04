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

import { useDeleteLetter, useLetters, type LetterListItem } from "../api/letters"

/** /letters: every cover letter, newest first (PRD 8). */
export function LettersPage() {
  const letters = useLetters()
  const newButton = (
    <Button asChild>
      <Link href="/letters/new">
        <PlusIcon aria-hidden /> New letter
      </Link>
    </Button>
  )

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Manifestos"
        description="Letters written for each job, with the same header as your letters. Export a PDF or copy the text into a form."
        actions={letters.data && letters.data.length > 0 ? newButton : undefined}
      />
      {letters.isPending ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" role="status" aria-busy="true" aria-label="Loading letters">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </div>
      ) : letters.isError ? (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="font-bold">Couldn&apos;t load your letters.</p>
          <Button variant="outline" onClick={() => letters.refetch()}>
            Try again
          </Button>
        </div>
      ) : letters.data.length === 0 ? (
        <EmptyState glyph="MA" title="No letters yet">
          <p>
            Start one here, or from a job in Job Watch so it&apos;s addressed to that company. Write it in paragraphs,
            then export an A4 PDF or copy the text.
          </p>
          <div className="mt-5">{newButton}</div>
        </EmptyState>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {letters.data.map((l) => (
            <li key={l.id} className="flex">
              <LetterCard letter={l} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function LetterCard({ letter }: { letter: LetterListItem }) {
  const versions = letter.cover_letter_versions[0]?.count ?? 0
  return (
    <article className="relative flex w-full flex-col gap-3 border-2 border-pow-black bg-pow-white p-5 transition-[translate,box-shadow] focus-within:shadow-brutal hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-brutal">
      <h2 className="text-lg leading-snug font-extrabold break-words">
        <Link href={`/letters/${letter.id}`} className="outline-none after:absolute after:inset-0 focus-visible:underline">
          {letter.title}
        </Link>
      </h2>
      {letter.jobs ? (
        <p className="flex items-center gap-2 text-sm font-bold">
          <BriefcaseIcon aria-hidden className="size-4 shrink-0" />
          {letter.jobs.title} · {letter.jobs.company}
        </p>
      ) : (
        <p className="text-sm font-semibold text-pow-muted">Not linked to a job</p>
      )}
      <p className="text-xs font-semibold text-pow-dark-grey">
        Edited {formatDateTime(letter.updated_at)} · {versions === 0 ? "No saved versions" : versions === 1 ? "1 saved version" : `${versions} saved versions`}
      </p>
      <div className="relative z-10 mt-auto flex gap-2 pt-2">
        <Button size="sm" variant="outline" asChild>
          <DownloadLink href={`/api/letters/${letter.id}/pdf?download=1`}>
            <FileDownIcon aria-hidden /> PDF<span className="sr-only"> of {letter.title}</span>
          </DownloadLink>
        </Button>
        <DeleteLetter letter={letter} />
      </div>
    </article>
  )
}

function DeleteLetter({ letter }: { letter: LetterListItem }) {
  const remove = useDeleteLetter()
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="ghost" aria-label={`Delete ${letter.title}`}>
          <Trash2Icon aria-hidden />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {letter.title}?</AlertDialogTitle>
          <AlertDialogDescription className="font-medium text-pow-dark-grey">
            The letter and all its saved versions are removed for good. Your jobs and resumes aren&apos;t affected.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() =>
              // mutateAsync: the card unmounts once the list refreshes.
              remove.mutateAsync(letter.id).then(
                () => toast.success(`Deleted ${letter.title}.`),
                () => toast.error("Couldn't delete the letter. Try again."),
              )
            }
          >
            Delete letter
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
