"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { ArrowLeftIcon } from "lucide-react"

import { PageHeader } from "@/components/shell/page-header"
import { Button } from "@/components/ui/button"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { Skeleton } from "@/components/ui/skeleton"
import { useJobs } from "@/features/jobs/api/jobs"
import type { Job } from "@/features/jobs/lib/types"

import { createLetter } from "../api/actions"
import { letterKeys } from "../api/letters"
import { suggestedLetterTitle } from "../lib/build"

/** /letters/new, optionally ?jobId=… from a job's Create cover letter. */
export function NewLetterPage() {
  const searchParams = useSearchParams()
  const jobs = useJobs()
  const jobId = searchParams.get("jobId")

  if (jobs.isPending) return <Skeleton className="h-80" />
  const job = jobs.data?.find((j) => j.id === jobId) ?? null
  return <NewLetterForm key={job?.id ?? "none"} jobs={jobs.data ?? []} job={job} />
}

function NewLetterForm({ jobs, job }: { jobs: Job[]; job: Job | null }) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const [title, setTitle] = useState(suggestedLetterTitle(job))
  const [jobId, setJobId] = useState(job?.id ?? "")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  return (
    <div className="flex flex-col gap-8">
      <Link
        href={job ? `/jobs/${job.id}` : "/letters"}
        className="flex items-center gap-2 self-start text-sm font-bold underline decoration-2 underline-offset-4 hover:decoration-pow-red"
      >
        <ArrowLeftIcon aria-hidden className="size-4" /> {job ? "Back to the job" : "All letters"}
      </Link>
      <PageHeader
        eyebrow="Better Letter"
        title="New cover letter"
        description="It starts with your profile's contact details, today's date, the job's company and four empty paragraphs to write."
      />
      <form
        noValidate
        className="flex max-w-xl flex-col gap-5 border-2 border-pow-black bg-pow-white p-5 shadow-brutal md:p-6"
        onSubmit={async (e) => {
          e.preventDefault()
          setSaving(true)
          const result = await createLetter({ title, jobId: jobId || null })
          if (!result.ok) {
            setSaving(false)
            setError(result.error)
            return
          }
          queryClient.invalidateQueries({ queryKey: letterKeys.all })
          router.replace(`/letters/${result.data.id}`)
        }}
      >
        <Field id="new-title" label="Title" required error={error ?? undefined} hint="For you only; also the PDF's file name.">
          {(a) => (
            <Input
              {...a}
              autoFocus
              value={title}
              maxLength={120}
              placeholder="e.g. Product Designer – Acme cover letter"
              onChange={(e) => {
                setTitle(e.target.value)
                if (error) setError(null)
              }}
            />
          )}
        </Field>
        <Field id="new-job" label="Linked job">
          {(a) => (
            <NativeSelect
              {...a}
              value={jobId}
              onChange={(e) => {
                const next = jobs.find((j) => j.id === e.target.value) ?? null
                // Follow the job in the title unless it was typed by hand.
                if (title === suggestedLetterTitle(jobs.find((j) => j.id === jobId) ?? null)) setTitle(suggestedLetterTitle(next))
                setJobId(e.target.value)
              }}
            >
              <option value="">No job</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title} · {j.company}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Button type="submit" className="self-start" disabled={saving}>
          {saving ? "Creating…" : "Create letter"}
        </Button>
      </form>
    </div>
  )
}
