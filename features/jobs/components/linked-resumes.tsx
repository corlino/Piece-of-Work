"use client"

import Link from "next/link"
import type { UseQueryResult } from "@tanstack/react-query"
import { FilePlusIcon, MailPlusIcon, type LucideIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useJobLetters } from "@/features/letters/api/letters"
import { useJobResumes } from "@/features/resumes/api/resumes"

import { formatDateTime } from "../lib/dates"

/** Resumes made for this job, and CREATE RESUME (PRD 3.4, journey 9.3, style guide 8.1). */
export function LinkedResumes({ jobId }: { jobId: string }) {
  return (
    <LinkedList
      items={useJobResumes(jobId)}
      base="/resumes"
      jobId={jobId}
      icon={FilePlusIcon}
      create="Create resume"
      empty="No resume for this job yet."
      error="Couldn't load linked resumes."
    />
  )
}

/** Cover letters written for this job, and CREATE COVER LETTER. */
export function LinkedLetters({ jobId }: { jobId: string }) {
  return (
    <LinkedList
      items={useJobLetters(jobId)}
      base="/letters"
      jobId={jobId}
      icon={MailPlusIcon}
      create="Create cover letter"
      empty="No cover letter for this job yet."
      error="Couldn't load linked cover letters."
    />
  )
}

function LinkedList({
  items,
  base,
  jobId,
  icon: Icon,
  create,
  empty,
  error,
}: {
  items: UseQueryResult<{ id: string; title: string; updated_at: string }[]>
  base: string
  jobId: string
  icon: LucideIcon
  create: string
  empty: string
  error: string
}) {
  if (items.isPending) return <Skeleton className="h-16" />
  if (items.isError) return <p className="text-sm font-bold">{error}</p>

  return (
    <div className="flex flex-col items-start gap-3">
      {items.data.length === 0 ? (
        <p className="text-sm font-medium text-pow-dark-grey">{empty}</p>
      ) : (
        <ul className="flex w-full flex-col gap-2">
          {items.data.map((r) => (
            <li key={r.id} className="flex flex-col border-2 border-pow-black bg-pow-white p-3">
              <Link
                href={`${base}/${r.id}`}
                className="font-extrabold underline decoration-2 underline-offset-4 hover:decoration-pow-red"
              >
                {r.title}
              </Link>
              <span className="text-xs font-semibold text-pow-dark-grey">Edited {formatDateTime(r.updated_at)}</span>
            </li>
          ))}
        </ul>
      )}
      <Button asChild>
        <Link href={`${base}/new?jobId=${jobId}`}>
          <Icon aria-hidden /> {create}
        </Link>
      </Button>
    </div>
  )
}
