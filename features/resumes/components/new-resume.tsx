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

import { createResume } from "../api/actions"
import { resumeKeys } from "../api/resumes"

/** /resumes/new, optionally ?jobId=… from a job's Create resume (journey 9.3). */
export function NewResumePage() {
  const searchParams = useSearchParams()
  const jobs = useJobs()
  const jobId = searchParams.get("jobId")

  if (jobs.isPending) return <Skeleton className="h-80" />
  const job = jobs.data?.find((j) => j.id === jobId) ?? null
  return <NewResumeForm key={job?.id ?? "none"} jobs={jobs.data ?? []} job={job} />
}

function suggestedTitle(job: Job | null) {
  return job ? `${job.title} – ${job.company}` : ""
}

function NewResumeForm({ jobs, job }: { jobs: Job[]; job: Job | null }) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const [title, setTitle] = useState(suggestedTitle(job))
  const [jobId, setJobId] = useState(job?.id ?? "")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  return (
    <div className="flex flex-col gap-8">
      <Link
        href={job ? `/jobs/${job.id}` : "/resumes"}
        className="flex items-center gap-2 self-start text-sm font-bold underline decoration-2 underline-offset-4 hover:decoration-pow-red"
      >
        <ArrowLeftIcon aria-hidden className="size-4" /> {job ? "Back to the job" : "All resumes"}
      </Link>
      <PageHeader
        eyebrow="Resume Soup"
        title="New resume"
        description="It starts with your profile's contact details and empty Summary, Experience, Education and Skills sections. Fill them from your library."
      />
      <form
        noValidate
        className="flex max-w-xl flex-col gap-5 border-2 border-pow-black bg-pow-white p-5 shadow-brutal md:p-6"
        onSubmit={async (e) => {
          e.preventDefault()
          setSaving(true)
          const result = await createResume({ title, jobId: jobId || null })
          if (!result.ok) {
            setSaving(false)
            setError(result.error)
            return
          }
          queryClient.invalidateQueries({ queryKey: resumeKeys.all })
          router.replace(`/resumes/${result.data.id}`)
        }}
      >
        <Field id="new-title" label="Title" required error={error ?? undefined} hint="For you only; also the PDF's file name.">
          {(a) => (
            <Input
              {...a}
              autoFocus
              value={title}
              maxLength={120}
              placeholder="e.g. Product Designer – Acme"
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
                if (title === suggestedTitle(jobs.find((j) => j.id === jobId) ?? null)) setTitle(suggestedTitle(next))
                setJobId(e.target.value)
              }}
            >
              <option value="">No job (standalone resume)</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title} · {j.company}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Button type="submit" className="self-start" disabled={saving}>
          {saving ? "Creating…" : "Create resume"}
        </Button>
      </form>
    </div>
  )
}
