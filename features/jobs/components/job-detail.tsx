"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useQueryClient } from "@tanstack/react-query"
import {
  ExternalLinkIcon,
  FileTextIcon,
  HistoryIcon,
  MailIcon,
  MessageSquareTextIcon,
  PencilIcon,
  PhoneIcon,
  Trash2Icon,
  UsersIcon,
} from "lucide-react"
import { toast } from "sonner"
import type { z } from "zod"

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
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"

import {
  useAddContact,
  useAddNote,
  useDeleteContact,
  useDeleteNote,
  useJobContacts,
  useJobEvents,
  useJobNotes,
} from "../api/details"
import { planMove, useDeleteJob, useJob, useMoveJob } from "../api/jobs"
import { jobKeys } from "../api/keys"
import { formatDate, formatDateTime } from "../lib/dates"
import { contactSchema, noteSchema } from "../lib/schema"
import { EMPLOYMENT_LABEL, STAGES, STATUS_BADGE, STATUS_LABEL, isJobStatus } from "../lib/stages"
import type { Job, JobEvent } from "../lib/types"

import { JobFormDialog } from "./job-form-dialog"

type JobDetailProps = {
  jobId: string
  /** Called after the job is deleted (close the panel or leave the page). */
  onDeleted: () => void
  /** Render the title as the page's h1 (full page) or a panel heading. */
  titleAs?: "h1" | "h2"
}

/** Job Detail View (PRD 3.4, style guide 8.1). */
export function JobDetail({ jobId, onDeleted, titleAs = "h2" }: JobDetailProps) {
  const { data: job, isPending, isError, refetch } = useJob(jobId)
  const [editing, setEditing] = useState(false)

  if (isPending) return <DetailSkeleton />
  if (isError)
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="font-bold">Couldn&apos;t load this job.</p>
        <Button variant="outline" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    )
  if (!job)
    return (
      <p role="alert" className="font-bold">
        This job no longer exists.
      </p>
    )

  const Title = titleAs

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-4 border-b-3 border-pow-black pb-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={STATUS_BADGE[job.status]}>{STATUS_LABEL[job.status]}</Badge>
          {job.employment_type && <Badge variant="outline">{EMPLOYMENT_LABEL[job.employment_type]}</Badge>}
        </div>
        <div>
          <Title className="font-display text-3xl leading-[0.95] uppercase md:text-4xl">{job.title}</Title>
          <p className="mt-2 text-lg font-extrabold">{job.company}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <StatusSelect job={job} />
          <Button variant="outline" onClick={() => setEditing(true)}>
            <PencilIcon aria-hidden /> Edit
          </Button>
          {job.posting_url && (
            <Button variant="outline" asChild>
              <a href={job.posting_url} target="_blank" rel="noopener noreferrer">
                <ExternalLinkIcon aria-hidden /> Open posting
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </Button>
          )}
        </div>
      </header>

      <Overview job={job} />

      <Section icon={FileTextIcon} title="Linked resume">
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm font-medium text-pow-dark-grey">No resume for this job yet.</p>
          <Button disabled>Create resume</Button>
          <p className="text-xs font-bold tracking-wide uppercase">The resume builder arrives in M4</p>
        </div>
      </Section>

      <Section icon={FileTextIcon} title="Job description">
        {job.description ? (
          <Description text={job.description} />
        ) : (
          <p className="text-sm font-medium text-pow-muted">No description saved. Use Edit to paste it.</p>
        )}
      </Section>

      <Notes jobId={job.id} />
      <Contacts jobId={job.id} />
      <History jobId={job.id} />

      <DeleteJob job={job} onDeleted={onDeleted} />

      <JobFormDialog open={editing} onOpenChange={setEditing} job={job} />
    </div>
  )
}

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>
  title: string
  children: React.ReactNode
}) {
  const id = `section-${title.toLowerCase().replace(/\W+/g, "-")}`
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h3 id={id} className="flex items-center gap-2 text-lg font-extrabold">
        <Icon aria-hidden className="size-5" />
        {title}
      </h3>
      {children}
    </section>
  )
}

function StatusSelect({ job }: { job: Job }) {
  const queryClient = useQueryClient()
  const move = useMoveJob()
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor="detail-status" className="sr-only">
        Stage
      </Label>
      <NativeSelect
        id="detail-status"
        value={job.status}
        className="w-44"
        onChange={(e) => {
          const status = e.target.value
          if (!isJobStatus(status) || status === job.status) return
          const jobs = queryClient.getQueryData<Job[]>(jobKeys.list()) ?? [job]
          move.mutate(planMove(jobs, { id: job.id, status }), {
            onSuccess: () => toast.success(`Moved to ${STATUS_LABEL[status]}.`),
          })
        }}
      >
        {STAGES.map((s) => (
          <option key={s.status} value={s.status}>
            {s.label}
          </option>
        ))}
      </NativeSelect>
    </div>
  )
}

function Overview({ job }: { job: Job }) {
  const rows: [string, string][] = [
    ["Location", job.location ?? ""],
    ["Salary range", job.salary_range ?? ""],
    ["Employment type", job.employment_type ? EMPLOYMENT_LABEL[job.employment_type] : ""],
    ["Date found", formatDate(job.date_discovered)],
    ["Deadline", formatDate(job.deadline)],
    ["Date applied", formatDate(job.date_applied)],
  ]
  return (
    <dl className="grid grid-cols-1 gap-0.5 border-2 border-pow-black bg-pow-black sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label} className="bg-pow-white p-3">
          <dt className="text-[11px] font-bold tracking-widest uppercase">{label}</dt>
          <dd className={value ? "mt-1 font-semibold" : "mt-1 font-medium text-pow-muted"}>{value || "Not set"}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Plain text only, never HTML (TAD 9.1). Long descriptions start collapsed. */
function Description({ text }: { text: string }) {
  const long = text.length > 900
  const [expanded, setExpanded] = useState(!long)
  return (
    <div className="flex flex-col items-start gap-3">
      <div
        id="job-description-text"
        className={
          expanded
            ? "w-full text-sm leading-relaxed font-medium whitespace-pre-wrap"
            : "relative max-h-64 w-full overflow-hidden text-sm leading-relaxed font-medium whitespace-pre-wrap after:absolute after:inset-x-0 after:bottom-0 after:h-16 after:bg-linear-to-t after:from-pow-white"
        }
      >
        {text}
      </div>
      {long && (
        <Button
          variant="link"
          className="h-auto px-0"
          aria-expanded={expanded}
          aria-controls="job-description-text"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? "Show less" : "Show full description"}
        </Button>
      )}
    </div>
  )
}

function Notes({ jobId }: { jobId: string }) {
  const { data: notes, isPending } = useJobNotes(jobId)
  const addNote = useAddNote(jobId)
  const deleteNote = useDeleteNote(jobId)
  const form = useForm<z.input<typeof noteSchema>, unknown, z.output<typeof noteSchema>>({
    resolver: zodResolver(noteSchema),
    defaultValues: { kind: "note", body: "" },
  })

  return (
    <Section icon={MessageSquareTextIcon} title="Notes and interview feedback">
      <form
        noValidate
        className="flex flex-col gap-3 border-2 border-pow-black bg-pow-off-white p-4"
        onSubmit={form.handleSubmit(async (values) => {
          try {
            await addNote.mutateAsync(values)
            form.reset({ kind: values.kind, body: "" })
          } catch {
            toast.error("Couldn't save the note. Try again.")
          }
        })}
      >
        <Field id="note-body" label="Add a note" required error={form.formState.errors.body?.message}>
          {(a) => <Textarea {...a} rows={3} {...form.register("body")} />}
        </Field>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="note-kind">Type</Label>
            <NativeSelect id="note-kind" className="w-48" {...form.register("kind")}>
              <option value="note">Note</option>
              <option value="interview">Interview feedback</option>
            </NativeSelect>
          </div>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            Save note
          </Button>
        </div>
      </form>

      {isPending ? (
        <Skeleton className="h-16" />
      ) : notes && notes.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {notes.map((note) => (
            <li key={note.id} className="flex flex-col gap-2 border-2 border-pow-black bg-pow-white p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant={note.kind === "interview" ? "default" : "outline"}>
                    {note.kind === "interview" ? "Interview" : "Note"}
                  </Badge>
                  <time dateTime={note.created_at} className="text-xs font-semibold text-pow-dark-grey">
                    {formatDateTime(note.created_at)}
                  </time>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Delete this note"
                  onClick={() =>
                    deleteNote.mutate(note.id, { onError: () => toast.error("Couldn't delete the note.") })
                  }
                >
                  <Trash2Icon aria-hidden />
                </Button>
              </div>
              <p className="text-sm font-medium whitespace-pre-wrap">{note.body}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm font-medium text-pow-muted">No notes yet.</p>
      )}
    </Section>
  )
}

function Contacts({ jobId }: { jobId: string }) {
  const { data: contacts, isPending } = useJobContacts(jobId)
  const addContact = useAddContact(jobId)
  const deleteContact = useDeleteContact(jobId)
  const [adding, setAdding] = useState(false)
  const form = useForm<z.input<typeof contactSchema>, unknown, z.output<typeof contactSchema>>({
    resolver: zodResolver(contactSchema),
    defaultValues: { name: "", role: "", email: "", phone: "" },
  })
  const errors = form.formState.errors

  return (
    <Section icon={UsersIcon} title="Recruiters and contacts">
      {isPending ? (
        <Skeleton className="h-16" />
      ) : contacts && contacts.length > 0 ? (
        <ul className="grid gap-3 sm:grid-cols-2">
          {contacts.map((c) => (
            <li key={c.id} className="flex items-start justify-between gap-2 border-2 border-pow-black bg-pow-white p-4">
              <div className="min-w-0">
                <p className="font-extrabold">{c.name}</p>
                {c.role && <p className="text-sm font-semibold text-pow-dark-grey">{c.role}</p>}
                {c.email && (
                  <a
                    href={`mailto:${c.email}`}
                    className="mt-1 flex items-center gap-1.5 text-sm font-semibold break-all underline decoration-2 underline-offset-2"
                  >
                    <MailIcon aria-hidden className="size-4 shrink-0" />
                    {c.email}
                  </a>
                )}
                {c.phone && (
                  <a
                    href={`tel:${c.phone.replace(/[^\d+]/g, "")}`}
                    className="mt-1 flex items-center gap-1.5 text-sm font-semibold underline decoration-2 underline-offset-2"
                  >
                    <PhoneIcon aria-hidden className="size-4 shrink-0" />
                    {c.phone}
                  </a>
                )}
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove ${c.name}`}
                onClick={() =>
                  deleteContact.mutate(c.id, { onError: () => toast.error("Couldn't remove the contact.") })
                }
              >
                <Trash2Icon aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm font-medium text-pow-muted">No contacts yet.</p>
      )}

      {adding ? (
        <form
          noValidate
          className="grid gap-4 border-2 border-pow-black bg-pow-off-white p-4 sm:grid-cols-2"
          onSubmit={form.handleSubmit(async (values) => {
            try {
              await addContact.mutateAsync(values)
              form.reset()
              setAdding(false)
            } catch {
              toast.error("Couldn't save the contact. Try again.")
            }
          })}
        >
          <Field id="contact-name" label="Name" required error={errors.name?.message}>
            {(a) => <Input {...a} autoFocus {...form.register("name")} />}
          </Field>
          <Field id="contact-role" label="Role" error={errors.role?.message}>
            {(a) => <Input {...a} placeholder="e.g. Recruiter" {...form.register("role")} />}
          </Field>
          <Field id="contact-email" label="Email" error={errors.email?.message}>
            {(a) => <Input {...a} type="email" {...form.register("email")} />}
          </Field>
          <Field id="contact-phone" label="Phone" error={errors.phone?.message}>
            {(a) => <Input {...a} type="tel" {...form.register("phone")} />}
          </Field>
          <div className="flex gap-3 sm:col-span-2">
            <Button type="submit" disabled={form.formState.isSubmitting}>
              Save contact
            </Button>
            <Button type="button" variant="outline" onClick={() => setAdding(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <Button variant="outline" className="self-start" onClick={() => setAdding(true)}>
          Add contact
        </Button>
      )}
    </Section>
  )
}

function describeEvent(e: JobEvent) {
  if (e.type === "created") return `Added to ${e.to_status ? STATUS_LABEL[e.to_status] : "the board"}`
  const from = e.from_status ? STATUS_LABEL[e.from_status] : "?"
  const to = e.to_status ? STATUS_LABEL[e.to_status] : "?"
  return `Moved from ${from} to ${to}`
}

function History({ jobId }: { jobId: string }) {
  const { data: events, isPending } = useJobEvents(jobId)
  return (
    <Section icon={HistoryIcon} title="Application history">
      {isPending ? (
        <Skeleton className="h-16" />
      ) : events && events.length > 0 ? (
        <ol className="flex flex-col border-l-3 border-pow-black">
          {events.map((e) => (
            <li key={e.id} className="relative py-2 pl-5">
              <span aria-hidden className="absolute top-3.5 -left-[7px] size-3 bg-pow-red" />
              <p className="text-sm font-extrabold">{describeEvent(e)}</p>
              <time dateTime={e.at} className="text-xs font-semibold text-pow-dark-grey">
                {formatDateTime(e.at)}
              </time>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm font-medium text-pow-muted">No history yet.</p>
      )}
    </Section>
  )
}

function DeleteJob({ job, onDeleted }: { job: Job; onDeleted: () => void }) {
  const deleteJob = useDeleteJob()
  return (
    <div className="border-t-3 border-pow-black pt-6">
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="destructive">
            <Trash2Icon aria-hidden /> Delete job
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this job?</AlertDialogTitle>
            <AlertDialogDescription className="font-medium text-pow-dark-grey">
              {job.title} at {job.company} will be removed with its notes, contacts and history. This can&apos;t be
              undone. Resumes made for it are kept, unlinked.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep job</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() =>
                deleteJob.mutate(job.id, {
                  onSuccess: () => {
                    toast.success("Job deleted.")
                    onDeleted()
                  },
                  onError: () => toast.error("Couldn't delete the job. Try again."),
                })
              }
            >
              Delete job
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading job">
      <Skeleton className="h-6 w-24" />
      <Skeleton className="h-10 w-3/4" />
      <Skeleton className="h-6 w-1/2" />
      <Skeleton className="h-40" />
    </div>
  )
}
