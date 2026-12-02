"use client"

import { useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { z } from "zod"

import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"

import { useCreateJob, useUpdateJob } from "../api/jobs"
import { jobKeys } from "../api/keys"
import { todayIso } from "../lib/dates"
import { emptyJobForm, jobFormSchema, jobToForm, type JobFormOutput, type JobFormValues } from "../lib/schema"
import { EMPLOYMENT_TYPES, STAGES } from "../lib/stages"
import type { Job, JobStatus } from "../lib/types"

type JobFormDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Edit this job; omit to add a new one. */
  job?: Job
  /** Column to add into. */
  defaultStatus?: JobStatus
  onCreated?: (job: Job) => void
}

/** Extra first-contact fields offered when adding a job (PRD 3.3). */
type CreateExtras = { contact_name: string; contact_info: string; note: string }
type FormValues = JobFormValues & Partial<CreateExtras>

export function JobFormDialog({ open, onOpenChange, job, defaultStatus, onCreated }: JobFormDialogProps) {
  const editing = Boolean(job)
  const queryClient = useQueryClient()
  const createJob = useCreateJob()
  const updateJob = useUpdateJob(job?.id ?? "")

  const form = useForm<FormValues, unknown, JobFormOutput & Partial<CreateExtras>>({
    resolver: zodResolver(jobFormSchema.extend(createExtrasSchema)),
    defaultValues: initialValues(job, defaultStatus),
  })
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = form

  // Fresh values each time the dialog opens.
  useEffect(() => {
    if (open) reset(initialValues(job, defaultStatus))
  }, [open, job, defaultStatus, reset])

  async function onSubmit(values: JobFormOutput & Partial<CreateExtras>) {
    const { contact_name, contact_info, note, ...jobValues } = values
    try {
      if (job) {
        await updateJob.mutateAsync(jobValues)
        toast.success("Job updated.")
      } else {
        const created = await createJob.mutateAsync(jobValues)
        await saveFirstContactAndNote(created.id, { contact_name, contact_info, note })
        queryClient.invalidateQueries({ queryKey: jobKeys.detail(created.id) })
        toast.success(`Added ${created.title} to ${STAGES.find((s) => s.status === created.status)!.label}.`)
        onCreated?.(created)
      }
      onOpenChange(false)
    } catch (err) {
      console.error(err)
      toast.error("Couldn't save the job. Check your connection and try again.")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-3xl font-normal uppercase">
            {editing ? "Edit job" : "Add a job"}
          </DialogTitle>
          <DialogDescription className="font-medium text-pow-dark-grey">
            Fields marked * are required. Everything else can wait.
          </DialogDescription>
        </DialogHeader>

        <form id="job-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5 sm:grid-cols-2">
          <Field id="title" label="Job title" required error={errors.title?.message}>
            {(a) => <Input {...a} autoFocus {...register("title")} />}
          </Field>
          <Field id="company" label="Company" required error={errors.company?.message}>
            {(a) => <Input {...a} {...register("company")} />}
          </Field>
          <Field
            id="posting_url"
            label="Job posting link"
            required
            error={errors.posting_url?.message}
            className="sm:col-span-2"
          >
            {(a) => <Input {...a} type="url" inputMode="url" placeholder="https://" {...register("posting_url")} />}
          </Field>
          <Field id="status" label="Stage" required error={errors.status?.message}>
            {(a) => (
              <NativeSelect {...a} {...register("status")}>
                {STAGES.map((s) => (
                  <option key={s.status} value={s.status}>
                    {s.label}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
          <Field id="employment_type" label="Employment type" error={errors.employment_type?.message}>
            {(a) => (
              <NativeSelect {...a} {...register("employment_type")}>
                <option value="">Not specified</option>
                {EMPLOYMENT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
          <Field id="location" label="Location" error={errors.location?.message}>
            {(a) => <Input {...a} placeholder="e.g. Vancouver or Remote" {...register("location")} />}
          </Field>
          <Field id="salary_range" label="Salary range" error={errors.salary_range?.message}>
            {(a) => <Input {...a} placeholder="e.g. $90k–$110k" {...register("salary_range")} />}
          </Field>
          <Field id="date_posted" label="Date posted" error={errors.date_posted?.message}>
            {(a) => <Input {...a} type="date" {...register("date_posted")} />}
          </Field>
          <Field id="date_discovered" label="Date found" error={errors.date_discovered?.message}>
            {(a) => <Input {...a} type="date" {...register("date_discovered")} />}
          </Field>
          <Field id="deadline" label="Application deadline" error={errors.deadline?.message}>
            {(a) => <Input {...a} type="date" {...register("deadline")} />}
          </Field>
          <Field
            id="date_applied"
            label="Date applied"
            hint="Filled in automatically when you move the job to Applied."
            error={errors.date_applied?.message}
          >
            {(a) => <Input {...a} type="date" {...register("date_applied")} />}
          </Field>
          <Field
            id="description"
            label="Job description"
            required
            hint="Paste the full posting. It's kept as plain text for later analysis."
            error={errors.description?.message}
            className="sm:col-span-2"
          >
            {(a) => <Textarea {...a} rows={8} className="max-h-96" {...register("description")} />}
          </Field>

          {!editing && (
            <fieldset className="grid gap-5 border-t-2 border-pow-black pt-5 sm:col-span-2 sm:grid-cols-2">
              <legend className="sr-only">First contact and notes</legend>
              <Field id="contact_name" label="Recruiter or hiring manager" error={errors.contact_name?.message}>
                {(a) => <Input {...a} {...register("contact_name")} />}
              </Field>
              <Field id="contact_info" label="Their email or phone" error={errors.contact_info?.message}>
                {(a) => <Input {...a} {...register("contact_info")} />}
              </Field>
              <Field id="note" label="Notes" error={errors.note?.message} className="sm:col-span-2">
                {(a) => <Textarea {...a} rows={3} {...register("note")} />}
              </Field>
            </fieldset>
          )}
        </form>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="job-form" disabled={isSubmitting} aria-busy={isSubmitting || undefined}>
            {isSubmitting ? "Saving…" : editing ? "Save changes" : "Add job"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const createExtrasSchema = {
  contact_name: z.string().trim().max(200).optional(),
  contact_info: z.string().trim().max(200).optional(),
  note: z.string().trim().max(10_000).optional(),
}

function initialValues(job: Job | undefined, defaultStatus: JobStatus | undefined): FormValues {
  if (job) return jobToForm(job)
  return {
    ...emptyJobForm(todayIso()),
    status: defaultStatus ?? "interested",
    contact_name: "",
    contact_info: "",
    note: "",
  }
}

/** Save the optional recruiter and note given when adding a job. */
async function saveFirstContactAndNote(jobId: string, extras: Partial<CreateExtras>) {
  const supabase = createClient()
  const writes: PromiseLike<{ error: { message: string } | null }>[] = []

  const name = extras.contact_name?.trim()
  const info = extras.contact_info?.trim()
  if (name || info) {
    const isEmail = Boolean(info && info.includes("@"))
    writes.push(
      supabase.from("job_contacts").insert({
        job_id: jobId,
        name: name || info!,
        email: isEmail ? info! : null,
        phone: info && !isEmail ? info : null,
      })
    )
  }
  const note = extras.note?.trim()
  if (note) writes.push(supabase.from("job_notes").insert({ job_id: jobId, kind: "note", body: note }))

  const results = await Promise.all(writes)
  const failed = results.find((r) => r.error)
  if (failed?.error) {
    // The job itself saved; tell the user the extras didn't.
    toast.error("The job was saved, but its contact or note wasn't. Add them from the job's details.")
  }
}
