"use client"

import Link from "next/link"
import { FilePlusIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useJobResumes } from "@/features/resumes/api/resumes"

import { formatDateTime } from "../lib/dates"

/** Resumes made for this job, and CREATE RESUME (PRD 3.4, journey 9.3, style guide 8.1). */
export function LinkedResumes({ jobId }: { jobId: string }) {
  const resumes = useJobResumes(jobId)
  const create = (
    <Button asChild>
      <Link href={`/resumes/new?jobId=${jobId}`}>
        <FilePlusIcon aria-hidden /> Create resume
      </Link>
    </Button>
  )

  if (resumes.isPending) return <Skeleton className="h-16" />
  if (resumes.isError) return <p className="text-sm font-bold">Couldn&apos;t load linked resumes.</p>

  return (
    <div className="flex flex-col items-start gap-3">
      {resumes.data.length === 0 ? (
        <p className="text-sm font-medium text-pow-dark-grey">No resume for this job yet.</p>
      ) : (
        <ul className="flex w-full flex-col gap-2">
          {resumes.data.map((r) => (
            <li key={r.id} className="flex flex-col border-2 border-pow-black bg-pow-white p-3">
              <Link
                href={`/resumes/${r.id}`}
                className="font-extrabold underline decoration-2 underline-offset-4 hover:decoration-pow-red"
              >
                {r.title}
              </Link>
              <span className="text-xs font-semibold text-pow-dark-grey">Edited {formatDateTime(r.updated_at)}</span>
            </li>
          ))}
        </ul>
      )}
      {create}
    </div>
  )
}
