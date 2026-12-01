"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import {
  ArrowLeftIcon,
  BriefcaseIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  ExternalLinkIcon,
  FileDownIcon,
  PlusIcon,
  SaveIcon,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { Skeleton } from "@/components/ui/skeleton"
import { useJobs } from "@/features/jobs/api/jobs"
import { AIPanel } from "@/features/ai/components/ai-panel"
import { useLibraryEntries, useSkills } from "@/features/library/api/library"
import type { LibraryEntry, SkillWithLinks } from "@/features/library/lib/types"

import { saveResumeVersion } from "../api/actions"
import { resumeKeys, useResume, useUpdateResume, type Resume } from "../api/resumes"
import { createSection } from "../lib/build"
import { SECTION_LABEL, SECTION_TYPES, readSnapshot, type ResumeSnapshot, type SectionType } from "../lib/snapshot"

import { BuilderContext, buildLookup, useBuilder } from "./builder-context"
import { CollapseButton, CollapsedSummary } from "./collapse-button"
import { HeaderEditor } from "./header-editor"
import { ResumePreview } from "./resume-preview"
import { SectionEditor } from "./section-editor"
import { useAutosave, type SaveStatus } from "./use-autosave"
import { useCollapsed } from "./use-collapsed"
import { VersionsPanel } from "./versions-panel"

/** /resumes/[resumeId]: the builder (PRD 5, TAD 7.4, style guide 8.2). */
export function ResumeBuilderPage() {
  const { resumeId } = useParams<{ resumeId: string }>()
  const resume = useResume(resumeId)
  const entries = useLibraryEntries()
  const skills = useSkills()

  if (resume.isPending || entries.isPending || skills.isPending) return <BuilderSkeleton />
  if (resume.isError || entries.isError || skills.isError)
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="font-bold">Couldn&apos;t load this resume.</p>
        <Button
          variant="outline"
          onClick={() => {
            resume.refetch()
            entries.refetch()
            skills.refetch()
          }}
        >
          Try again
        </Button>
      </div>
    )
  if (!resume.data)
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="font-bold">This resume no longer exists.</p>
        <Button variant="outline" asChild>
          <Link href="/resumes">Back to resumes</Link>
        </Button>
      </div>
    )

  const snapshot = readSnapshot(resume.data.draft)
  if (!snapshot)
    return (
      <p role="alert" className="font-bold">
        This resume was saved in a format this version of the app can&apos;t read, so it isn&apos;t opened to protect
        it.
      </p>
    )

  return <Builder key={resume.data.id} resume={resume.data} initial={snapshot} entries={entries.data} skills={skills.data} />
}

function Builder({
  resume,
  initial,
  entries,
  skills,
}: {
  resume: Resume
  initial: ResumeSnapshot
  entries: LibraryEntry[]
  skills: SkillWithLinks[]
}) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState(initial)
  const [view, setView] = useState<"edit" | "ai" | "preview">("edit")
  const [announcement, setAnnouncement] = useState("")
  const { status, error, flush } = useAutosave(resume.id, draft, false)
  const library = useMemo(() => buildLookup(entries, skills), [entries, skills])
  const { collapsed, toggle, setAll } = useCollapsed(resume.id)
  const context = useMemo(
    () => ({ draft, update: setDraft, library, announce: setAnnouncement, collapsed, toggle }),
    [draft, library, collapsed, toggle],
  )

  // Keep the cached copy in step, so coming back to this page shows the latest draft.
  useEffect(() => {
    queryClient.setQueryData<Resume | null>(resumeKeys.detail(resume.id), (old) => (old ? { ...old, draft } : old))
  }, [draft, queryClient, resume.id])

  const pdfUrl = `/api/resumes/${resume.id}/pdf`

  async function saveVersion(note: string) {
    if (!(await flush())) return { ok: false as const, error: "Save failed. Try again." }
    const result = await saveResumeVersion(resume.id, draft, { note })
    if (!result.ok) return result
    toast.success(`Saved version ${result.data.versionNo}.`)
    queryClient.invalidateQueries({ queryKey: resumeKeys.versions(resume.id) })
    queryClient.invalidateQueries({ queryKey: resumeKeys.list() })
    return { ok: true as const, versionNo: result.data.versionNo }
  }

  async function openPdf() {
    // Open the tab now (popup blockers allow it during the click), then point it at the PDF once saved.
    const tab = window.open("", "_blank")
    const ok = await flush()
    if (!ok) {
      tab?.close()
      toast.error("Save failed, so the PDF would be out of date. Try again.")
      return
    }
    if (tab) tab.location.href = pdfUrl
    else toast.error("Your browser blocked the new tab. Use Download PDF instead.")
  }

  async function downloadPdf() {
    if (!(await flush())) {
      toast.error("Save failed, so the PDF would be out of date. Try again.")
      return
    }
    const a = document.createElement("a")
    a.href = `${pdfUrl}?download=1`
    a.download = ""
    document.body.append(a)
    a.click()
    a.remove()
  }

  const present = new Set(draft.sections.map((s) => s.type))
  const addable = SECTION_TYPES.filter((t) => t === "custom" || !present.has(t))

  return (
    <BuilderContext.Provider value={context}>
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-4 border-b-3 border-pow-black pb-6">
          <Link href="/resumes" className="flex items-center gap-2 self-start text-sm font-bold underline decoration-2 underline-offset-4 hover:decoration-pow-red">
            <ArrowLeftIcon aria-hidden className="size-4" /> All resumes
          </Link>
          <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
            <div className="min-w-0">
              <p className="mb-2 text-xs font-bold tracking-widest uppercase">
                <span className="mr-2 inline-block size-2.5 bg-pow-red align-middle" aria-hidden />
                Resume Soup
              </p>
              <h1 className="font-display text-3xl leading-[0.95] tracking-tight break-words uppercase md:text-4xl">{resume.title}</h1>
              {resume.jobs && (
                <p className="mt-2 flex items-center gap-2 text-sm font-bold">
                  <BriefcaseIcon aria-hidden className="size-4" />
                  For{" "}
                  <Link href={`/jobs/${resume.jobs.id}`} className="underline decoration-2 underline-offset-4 hover:decoration-pow-red">
                    {resume.jobs.title} · {resume.jobs.company}
                  </Link>
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center">
              <SaveIndicator status={status} error={error} onRetry={() => void flush()} />
              <SaveVersion
                onSave={async (note) => {
                  const result = await saveVersion(note)
                  return result.ok ? null : result.error
                }}
              />
              <VersionsPanel
                resumeId={resume.id}
                onRestore={(snapshot, versionNo) => {
                  setDraft(snapshot)
                  toast.success(`Restored version ${versionNo} to the draft.`)
                }}
              />
              <Button variant="outline" onClick={() => void openPdf()}>
                <ExternalLinkIcon aria-hidden /> View <span className="hidden sm:inline">exact </span>PDF<span className="sr-only"> (opens in a new tab)</span>
              </Button>
              <Button onClick={() => void downloadPdf()}>
                <FileDownIcon aria-hidden /> Download PDF
              </Button>
            </div>
          </div>
        </header>

        <p className="sr-only" role="status" aria-live="polite">
          {announcement}
        </p>

        {/* Phones: separate Edit, AI and Preview views (style guide 11.1), kept in reach under the top bar. */}
        <div className="sticky top-14 z-30 grid grid-cols-3 border-2 border-pow-black bg-pow-white md:top-0 lg:hidden" role="group" aria-label="Show">
          {(["edit", "ai", "preview"] as const).map((v) => (
            <ViewButton key={v} pressed={view === v} onClick={() => setView(v)}>
              {VIEW_LABEL[v]}
            </ViewButton>
          ))}
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-2 2xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div className="flex min-w-0 flex-col gap-5">
            {/* Wide screens: the left column switches between editing and AI; the preview stays. */}
            <div className="hidden grid-cols-2 border-2 border-pow-black lg:grid" role="group" aria-label="Left column shows">
              {(["edit", "ai"] as const).map((v) => (
                <ViewButton key={v} pressed={v === "ai" ? view === "ai" : view !== "ai"} onClick={() => setView(v)}>
                  {VIEW_LABEL[v]}
                </ViewButton>
              ))}
            </div>
            <div className={view === "ai" ? "flex flex-col gap-5" : "hidden"}>
              <AIPanel resume={resume} saveVersion={saveVersion} />
            </div>
          <div className={`flex min-w-0 flex-col gap-5 ${view === "edit" ? "" : view === "ai" ? "hidden" : "hidden lg:flex"}`}>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Cards">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setAll(["details", "header", ...draft.sections.map((s) => s.id)])
                  setAnnouncement("Collapsed every card.")
                }}
              >
                <ChevronsDownUpIcon aria-hidden /> Collapse all
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={collapsed.size === 0}
                onClick={() => {
                  setAll([])
                  setAnnouncement("Expanded every card.")
                }}
              >
                <ChevronsUpDownIcon aria-hidden /> Expand all
              </Button>
            </div>
            <ResumeDetails resume={resume} />
            <HeaderEditor />
            {draft.sections.map((section, i) => (
              <SectionEditor key={section.id} section={section} index={i} total={draft.sections.length} />
            ))}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button id="add-section" variant="outline" className="self-start">
                  <PlusIcon aria-hidden /> Add section
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {addable.map((type) => (
                  <DropdownMenuItem
                    key={type}
                    onSelect={() => {
                      const section = createSection(type as SectionType)
                      setDraft((d) => ({ ...d, sections: [...d.sections, section] }))
                      setAnnouncement(`Added the ${SECTION_LABEL[type]} section.`)
                      requestAnimationFrame(() => document.getElementById(`section-${section.id}-title`)?.focus())
                    }}
                  >
                    {SECTION_LABEL[type]}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          </div>

          <div className={`min-w-0 lg:sticky lg:top-6 ${view === "preview" ? "" : "hidden lg:block"}`}>
            <div
              tabIndex={0}
              role="region"
              aria-label="Live preview"
              className="border-2 border-pow-black bg-pow-light-grey p-3 md:p-5 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto"
            >
              <ResumePreview snapshot={draft} />
            </div>
            <p className="mt-2 text-xs font-semibold text-pow-muted">
              Page breaks are approximate. View exact PDF shows the real pages.
            </p>
          </div>
        </div>
      </div>
    </BuilderContext.Provider>
  )
}

const VIEW_LABEL = { edit: "Edit", ai: "AI assistant", preview: "Preview" } as const

function ViewButton({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className="h-11 text-sm font-extrabold uppercase aria-pressed:bg-pow-black aria-pressed:text-pow-white focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-pow-red"
    >
      {children}
    </button>
  )
}

function SaveIndicator({ status, error, onRetry }: { status: SaveStatus; error: string | null; onRetry: () => void }) {
  return (
    <div role="status" aria-live="polite" className="col-span-2 flex items-center gap-2 text-sm font-bold">
      {status === "error" ? (
        <>
          <span aria-hidden className="inline-block size-2.5 bg-pow-red" />
          <span>{error ?? "Not saved."}</span>
          <Button size="sm" variant="outline" onClick={onRetry}>
            Retry
          </Button>
        </>
      ) : (
        <span className="text-pow-dark-grey">
          {status === "saved" ? "All changes saved" : status === "saving" ? "Saving…" : "Unsaved changes"}
        </span>
      )}
    </div>
  )
}

function SaveVersion({ onSave }: { onSave: (note: string) => Promise<string | null> }) {
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (o) {
          setNote("")
          setError(null)
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <SaveIcon aria-hidden /> Save version
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl font-normal uppercase">Save a version</DialogTitle>
          <DialogDescription className="font-medium text-pow-dark-grey">
            Keeps a copy of the resume as it is now. You can keep editing the draft afterwards.
          </DialogDescription>
        </DialogHeader>
        <form
          id="version-form"
          className="flex flex-col gap-2"
          onSubmit={async (e) => {
            e.preventDefault()
            setSaving(true)
            const message = await onSave(note)
            setSaving(false)
            if (message) setError(message)
            else setOpen(false)
          }}
        >
          <Label htmlFor="version-note">
            Note <span className="text-xs font-semibold text-pow-muted">(optional)</span>
          </Label>
          <Input
            id="version-note"
            value={note}
            maxLength={200}
            placeholder="e.g. Sent with the application"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "version-error" : undefined}
            onChange={(e) => setNote(e.target.value)}
          />
          {error && (
            <p id="version-error" className="flex items-start gap-2 text-sm font-bold">
              <span aria-hidden className="mt-1 inline-block size-2.5 shrink-0 bg-pow-red" />
              {error}
            </p>
          )}
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" form="version-form" disabled={saving}>
            {saving ? "Saving…" : "Save version"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Title and linked job. These are resume settings, saved straight away. */
function ResumeDetails({ resume }: { resume: Resume }) {
  const updateResume = useUpdateResume(resume.id)
  const jobs = useJobs()
  const [title, setTitle] = useState(resume.title)
  const [titleError, setTitleError] = useState<string | null>(null)
  const open = !useBuilder().collapsed.has("details")

  function saveTitle() {
    const value = title.trim()
    if (!value) {
      setTitleError("Give the resume a title.")
      return
    }
    setTitleError(null)
    if (value === resume.title) return
    updateResume.mutateAsync({ title: value }).catch(() => toast.error("Couldn't rename the resume. Try again."))
  }

  return (
    <section aria-labelledby="details-heading" className="flex flex-col gap-4 border-2 border-pow-black bg-pow-white p-3 shadow-brutal-sm sm:p-4 md:p-5">
      <div className="flex items-center gap-2">
        <CollapseButton id="details" name="Resume details" controls="details-body" />
        <h2 id="details-heading" className="text-xl font-extrabold">
          Resume details
        </h2>
      </div>
      {!open && <CollapsedSummary>{[resume.title, resume.jobs ? `for ${resume.jobs.title}` : null].filter(Boolean).join(" ")}</CollapsedSummary>}
      <div id="details-body" hidden={!open} className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="resume-title">Title</Label>
          <Input
            id="resume-title"
            value={title}
            maxLength={120}
            aria-invalid={titleError ? true : undefined}
            aria-describedby={titleError ? "resume-title-error" : "resume-title-hint"}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={saveTitle}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault()
                saveTitle()
              }
            }}
          />
          {titleError ? (
            <p id="resume-title-error" className="flex items-start gap-2 text-sm font-bold">
              <span aria-hidden className="mt-1 inline-block size-2.5 shrink-0 bg-pow-red" />
              {titleError}
            </p>
          ) : (
            <p id="resume-title-hint" className="text-xs font-semibold text-pow-muted">
              For you only; also the PDF&apos;s file name.
            </p>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="resume-job">Linked job</Label>
          <NativeSelect
            id="resume-job"
            value={resume.job_id ?? ""}
            disabled={jobs.isPending || updateResume.isPending}
            onChange={(e) => {
              const jobId = e.target.value || null
              updateResume.mutateAsync({ job_id: jobId }).then(
                () => toast.success(jobId ? "Linked to the job." : "Unlinked from the job."),
                () => toast.error("Couldn't change the linked job. Try again."),
              )
            }}
          >
            <option value="">No job (standalone resume)</option>
            {jobs.data?.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title} · {j.company}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
    </section>
  )
}

function BuilderSkeleton() {
  return (
    <div className="flex flex-col gap-6" role="status" aria-busy="true" aria-label="Loading resume">
      <Skeleton className="h-28" />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-5">
          <Skeleton className="h-40" />
          <Skeleton className="h-64" />
        </div>
        <Skeleton className="hidden aspect-[210/297] lg:block" />
      </div>
    </div>
  )
}
