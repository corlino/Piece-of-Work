"use client"

import { useEffect, useState, type ReactNode } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowUpIcon,
  BriefcaseIcon,
  ChevronDownIcon,
  CopyIcon,
  ExternalLinkIcon,
  FileDownIcon,
  PlusIcon,
  SparklesIcon,
  Trash2Icon,
  UserRoundIcon,
} from "lucide-react"
import { toast } from "sonner"

import { SaveIndicator, SaveVersion, ViewButton } from "@/components/editor/editor-controls"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { AIRequestError } from "@/features/ai/api/ai"
import { announceSwitch } from "@/features/ai/components/ai-panel"
import { useJobs } from "@/features/jobs/api/jobs"
import { useProfile } from "@/features/resumes/api/resumes"
import { HeaderFields } from "@/features/resumes/components/header-editor"
import { headerFromProfile } from "@/features/resumes/lib/build"
import { MAX_LINE, MAX_TEXT } from "@/features/resumes/lib/snapshot"
import { DesignPicker } from "@/features/resumes/components/design-picker"
import { isStandalone, shareFile } from "@/lib/share-file"
import { useAutosave } from "@/lib/hooks/use-autosave"

import { saveLetterDraft, saveLetterVersion } from "../api/actions"
import { useRewriteParagraph } from "../api/ai"
import { letterKeys, useLetter, useUpdateLetter, type Letter } from "../api/letters"
import { letterText, paragraph, wordCount } from "../lib/build"
import {
  PARAGRAPH_ROLES,
  ROLE_LABEL,
  readLetter,
  type LetterParagraph,
  type LetterRecipient,
  type LetterSnapshot,
  type ParagraphRole,
} from "../lib/snapshot"

import { DEFAULT_CHOICES, LetterAIPanel, useLetterPicks, type AIChoices } from "./letter-ai-panel"
import type { RewriteInput, RewriteOutcome } from "./letter-critique-panel"
import { LetterPreview } from "./letter-preview"
import { LetterVersionsPanel } from "./letter-versions-panel"

const MAX_PARAGRAPHS = 12

/** /letters/[letterId]: the cover letter editor with a live preview (PRD 8). */
export function LetterEditorPage() {
  const { letterId } = useParams<{ letterId: string }>()
  const letter = useLetter(letterId)

  if (letter.isPending) return <EditorSkeleton />
  if (letter.isError)
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="font-bold">Couldn&apos;t load this letter.</p>
        <Button variant="outline" onClick={() => letter.refetch()}>
          Try again
        </Button>
      </div>
    )
  if (!letter.data)
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="font-bold">This letter no longer exists.</p>
        <Button variant="outline" asChild>
          <Link href="/letters">Back to letters</Link>
        </Button>
      </div>
    )

  const initial = readLetter(letter.data.draft)
  if (!initial)
    return (
      <p role="alert" className="font-bold">
        This letter was saved in a format this version of the app can&apos;t read, so it isn&apos;t opened to protect it.
      </p>
    )

  return <Editor key={letter.data.id} letter={letter.data} initial={initial} />
}

type Update = (fn: (d: LetterSnapshot) => LetterSnapshot) => void

function Editor({ letter, initial }: { letter: Letter; initial: LetterSnapshot }) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState(initial)
  const [view, setView] = useState<"edit" | "ai" | "preview">("edit")
  const [announcement, setAnnouncement] = useState("")
  const { status, error, flush } = useAutosave(letter.id, draft, false, saveLetterDraft)
  const [choices, setChoices] = useState<AIChoices>(DEFAULT_CHOICES)
  const { picks } = useLetterPicks(letter, choices)
  const rewriteParagraph = useRewriteParagraph(letter.id)

  // Keep the cached copy in step, so coming back to this page shows the latest draft.
  useEffect(() => {
    queryClient.setQueryData<Letter | null>(letterKeys.detail(letter.id), (old) => (old ? { ...old, draft } : old))
  }, [draft, queryClient, letter.id])

  const pdfUrl = `/api/letters/${letter.id}/pdf`

  async function saveAs(note: string): Promise<{ ok: true; versionNo: number } | { ok: false; error: string }> {
    if (!(await flush())) return { ok: false, error: "Save failed. Try again." }
    const result = await saveLetterVersion(letter.id, draft, { note })
    if (!result.ok) return result
    toast.success(`Saved version ${result.data.versionNo}.`)
    queryClient.invalidateQueries({ queryKey: letterKeys.versions(letter.id) })
    queryClient.invalidateQueries({ queryKey: letterKeys.list() })
    return { ok: true, versionNo: result.data.versionNo }
  }

  async function saveVersion(note: string) {
    const saved = await saveAs(note)
    return saved.ok ? null : saved.error
  }

  async function openPdf() {
    if (isStandalone()) return sharePdfFromEditor()
    // Open the tab now (popup blockers allow it during the click), then point it at the PDF once saved.
    const tab = window.open("", "_blank")
    if (!(await flush())) {
      tab?.close()
      toast.error("Save failed, so the PDF would be out of date. Try again.")
      return
    }
    if (tab) tab.location.href = pdfUrl
    else toast.error("Your browser blocked the new tab. Use Download PDF instead.")
  }

  /** Home Screen app: new tabs and downloads lose the sign-in, so share the file instead (lib/share-file.ts). */
  async function sharePdfFromEditor() {
    if (!(await flush())) {
      toast.error("Save failed, so the PDF would be out of date. Try again.")
      return
    }
    const outcome = await shareFile(`${pdfUrl}?download=1`)
    if (outcome === "failed") toast.error("Couldn't get the PDF. Try again.")
    if (outcome === "unsupported") toast.error("This device can't share files. Open the app in Safari to download the PDF.")
  }

  async function downloadPdf() {
    if (isStandalone()) return sharePdfFromEditor()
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

  async function copyText(includeHeader: boolean) {
    try {
      await navigator.clipboard.writeText(letterText(draft, { includeHeader }))
      toast.success(includeHeader ? "Copied the letter." : "Copied the letter without the header.")
    } catch {
      toast.error("Your browser didn't allow copying. Select the text in the preview instead.")
    }
  }

  /** Rewrite one paragraph with AI, from the person's request or a critique suggestion. */
  async function rewriteWith(paragraphId: string, input: RewriteInput): Promise<RewriteOutcome> {
    try {
      const res = await rewriteParagraph.mutateAsync({ draft, paragraphId, picks, tone: choices.tone, ...input })
      announceSwitch(res.notices)
      const before = draft.paragraphs.find((p) => p.id === paragraphId)
      const number = draft.paragraphs.findIndex((p) => p.id === paragraphId) + 1
      setDraft((d) => ({
        ...d,
        paragraphs: d.paragraphs.map((p) => (p.id === paragraphId ? { ...p, text: res.text, sources: res.sources, edited: false } : p)),
      }))
      const undo = () => {
        if (!before) return
        setDraft((d) => ({ ...d, paragraphs: d.paragraphs.map((p) => (p.id === paragraphId ? before : p)) }))
        setAnnouncement(`Paragraph ${number} is back as it was.`)
      }
      toast.success(`Rewrote paragraph ${number}.`, { action: before ? { label: "Undo", onClick: undo } : undefined })
      for (const w of res.warnings) toast.warning(w, { duration: 10_000 })
      return { ok: true, text: res.text, undo }
    } catch (e) {
      return { ok: false, error: e instanceof AIRequestError ? e.message : "Couldn't rewrite the paragraph. Try again." }
    }
  }

  /** The Edit view's ✨ dialog: an error message, or null when done. */
  async function rewrite(paragraphId: string, request: string): Promise<string | null> {
    const res = await rewriteWith(paragraphId, { request })
    return res.ok ? null : res.error
  }

  const words = wordCount(draft)

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 border-b-3 border-pow-black pb-6">
        <Link
          href="/letters"
          className="flex items-center gap-2 self-start text-sm font-bold underline decoration-2 underline-offset-4 hover:decoration-pow-red"
        >
          <ArrowLeftIcon aria-hidden className="size-4" /> All letters
        </Link>
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div className="min-w-0">
            <h1 className="font-display text-3xl leading-[0.95] tracking-tight break-words uppercase md:text-4xl">
              {letter.title}
            </h1>
            {letter.jobs && (
              <p className="mt-2 flex items-center gap-2 text-sm font-bold">
                <BriefcaseIcon aria-hidden className="size-4" />
                For{" "}
                <Link
                  href={`/jobs/${letter.jobs.id}`}
                  className="underline decoration-2 underline-offset-4 hover:decoration-pow-red"
                >
                  {letter.jobs.title} · {letter.jobs.company}
                </Link>
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center">
            <SaveIndicator status={status} error={error} onRetry={() => void flush()} />
            <SaveVersion what="letter" onSave={saveVersion} />
            <LetterVersionsPanel
              letterId={letter.id}
              onRestore={(snapshot, versionNo) => {
                setDraft(snapshot)
                toast.success(`Restored version ${versionNo} to the draft.`)
              }}
            />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline">
                  <CopyIcon aria-hidden /> Copy text <ChevronDownIcon aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => void copyText(true)}>Whole letter</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void copyText(false)}>
                  Without the header (for a form&apos;s text box)
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button variant="outline" onClick={() => void openPdf()}>
              <ExternalLinkIcon aria-hidden /> View <span className="hidden sm:inline">exact </span>PDF
              <span className="sr-only"> (opens in a new tab)</span>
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
      <div
        className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-30 grid grid-cols-3 border-2 border-pow-black bg-pow-white md:top-0 lg:hidden"
        role="group"
        aria-label="Show"
      >
        {(["edit", "ai", "preview"] as const).map((v) => (
          <ViewButton key={v} pressed={view === v} onClick={() => setView(v)}>
            {VIEW_LABEL[v]}
          </ViewButton>
        ))}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2 2xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className={`flex min-w-0 flex-col gap-5 ${view === "preview" ? "hidden lg:flex" : ""}`}>
          {/* Wide screens: the left column switches between editing and AI; the preview stays. */}
          <div className="hidden grid-cols-2 border-2 border-pow-black lg:grid" role="group" aria-label="Left column shows">
            {(["edit", "ai"] as const).map((v) => (
              <ViewButton key={v} pressed={v === "ai" ? view === "ai" : view !== "ai"} onClick={() => setView(v)}>
                {VIEW_LABEL[v]}
              </ViewButton>
            ))}
          </div>
          <div className={view === "ai" ? "flex flex-col gap-5" : "hidden"}>
            <LetterAIPanel
              letter={letter}
              draft={draft}
              choices={choices}
              setChoices={setChoices}
              onDraft={(paragraphs) => {
                setDraft((d) => ({ ...d, paragraphs }))
                setAnnouncement(`The AI wrote ${paragraphs.length} paragraphs.`)
              }}
              onResearch={(research) => setDraft((d) => ({ ...d, research }))}
              saveVersion={saveAs}
              onRewrite={letter.analysis_id ? rewriteWith : undefined}
            />
          </div>
          <div className={view === "ai" ? "hidden" : "flex min-w-0 flex-col gap-5"}>
            <LetterDetails letter={letter} />
            <SenderCard draft={draft} update={setDraft} announce={setAnnouncement} />
            <RecipientCard draft={draft} update={setDraft} />
            <ParagraphsCard
              draft={draft}
              update={setDraft}
              announce={setAnnouncement}
              words={words}
              onRewrite={letter.analysis_id ? rewrite : undefined}
            />
            <ClosingCard draft={draft} update={setDraft} />
          </div>
        </div>

        <div className={`min-w-0 lg:sticky lg:top-6 ${view === "preview" ? "" : "hidden lg:block"}`}>
          <DesignPicker id="letter" design={draft.design} size={draft.size} onChange={(next) => setDraft((d) => ({ ...d, ...next }))} />
          <div
            tabIndex={0}
            role="region"
            aria-label="Live preview"
            className="border-2 border-pow-black bg-pow-light-grey p-3 md:p-5 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto"
          >
            <LetterPreview letter={draft} />
          </div>
          <p className="mt-2 text-xs font-semibold text-pow-muted">
            {words} {words === 1 ? "word" : "words"} in the paragraphs. Page breaks are approximate; View exact PDF shows
            the real pages.
          </p>
        </div>
      </div>
    </div>
  )
}

const VIEW_LABEL = { edit: "Edit", ai: "AI draft", preview: "Preview" } as const

function Card({ id, title, action, children }: { id: string; title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section
      aria-labelledby={`${id}-heading`}
      className="flex flex-col gap-4 border-2 border-pow-black bg-pow-white p-3 shadow-brutal-sm sm:p-4 md:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 id={`${id}-heading`} className="text-xl font-extrabold">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  )
}

function TextField({
  id,
  label,
  value,
  onChange,
  placeholder,
  className,
  autoComplete,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  autoComplete?: string
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={value}
        maxLength={MAX_LINE}
        placeholder={placeholder}
        autoComplete={autoComplete ?? "off"}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}

/** Title and linked job. These are letter settings, saved straight away. */
function LetterDetails({ letter }: { letter: Letter }) {
  const updateLetter = useUpdateLetter(letter.id)
  const jobs = useJobs()
  const [title, setTitle] = useState(letter.title)
  const [titleError, setTitleError] = useState<string | null>(null)

  function saveTitle() {
    const value = title.trim()
    if (!value) {
      setTitleError("Give the letter a title.")
      return
    }
    setTitleError(null)
    if (value === letter.title) return
    updateLetter.mutateAsync({ title: value }).catch(() => toast.error("Couldn't rename the letter. Try again."))
  }

  return (
    <Card id="details" title="Letter details">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="letter-title">Title</Label>
          <Input
            id="letter-title"
            value={title}
            maxLength={120}
            aria-invalid={titleError ? true : undefined}
            aria-describedby={titleError ? "letter-title-error" : "letter-title-hint"}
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
            <p id="letter-title-error" className="flex items-start gap-2 text-sm font-bold">
              <span aria-hidden className="mt-1 inline-block size-2.5 shrink-0 bg-pow-red" />
              {titleError}
            </p>
          ) : (
            <p id="letter-title-hint" className="text-xs font-semibold text-pow-muted">
              For you only; also the PDF&apos;s file name.
            </p>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="letter-job">Linked job</Label>
          <NativeSelect
            id="letter-job"
            value={letter.job_id ?? ""}
            disabled={jobs.isPending || updateLetter.isPending}
            onChange={(e) => {
              const jobId = e.target.value || null
              updateLetter.mutateAsync({ job_id: jobId }).then(
                () => toast.success(jobId ? "Linked to the job." : "Unlinked from the job."),
                () => toast.error("Couldn't change the linked job. Try again."),
              )
            }}
          >
            <option value="">No job</option>
            {jobs.data?.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title} · {j.company}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
    </Card>
  )
}

/** Your contact details, as on your resumes. */
function SenderCard({ draft, update, announce }: { draft: LetterSnapshot; update: Update; announce: (m: string) => void }) {
  const profile = useProfile()
  return (
    <Card
      id="sender"
      title="Your details"
      action={
        <Button
          variant="outline"
          size="sm"
          disabled={!profile.data}
          onClick={() => {
            const header = headerFromProfile(profile.data, draft.header.headline)
            update((d) => ({ ...d, header }))
            announce("Contact details copied from your profile.")
          }}
        >
          <UserRoundIcon aria-hidden /> Use my profile
        </Button>
      }
    >
      <HeaderFields header={draft.header} onChange={(patch) => update((d) => ({ ...d, header: { ...d.header, ...patch } }))} />
    </Card>
  )
}

const RECIPIENT_FIELDS: { key: keyof LetterRecipient; label: string; placeholder: string }[] = [
  { key: "name", label: "Their name", placeholder: "e.g. Sam Rivera (leave blank if unknown)" },
  { key: "title", label: "Their title", placeholder: "e.g. Head of Design" },
  { key: "company", label: "Company", placeholder: "e.g. Acme" },
  { key: "address", label: "Address", placeholder: "e.g. 1 Main Street, Dublin" },
]

function RecipientCard({ draft, update }: { draft: LetterSnapshot; update: Update }) {
  return (
    <Card id="recipient" title="Date and recipient">
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          id="letter-date"
          label="Date"
          value={draft.date}
          className="sm:col-span-2"
          onChange={(date) => update((d) => ({ ...d, date }))}
        />
        {RECIPIENT_FIELDS.map((f) => (
          <TextField
            key={f.key}
            id={`recipient-${f.key}`}
            label={f.label}
            value={draft.recipient[f.key]}
            placeholder={f.placeholder}
            onChange={(value) => update((d) => ({ ...d, recipient: { ...d.recipient, [f.key]: value } }))}
          />
        ))}
        <TextField
          id="letter-greeting"
          label="Greeting"
          value={draft.greeting}
          placeholder="e.g. Dear Sam Rivera,"
          className="sm:col-span-2"
          onChange={(greeting) => update((d) => ({ ...d, greeting }))}
        />
      </div>
    </Card>
  )
}

const PROMPTS: Record<ParagraphRole, string> = {
  opening: "Which role you're applying for, and the one reason you're a strong fit.",
  body: "Evidence: something you did, how, and the result. Tie it to what the job asks for.",
  closing: "Restate your interest, and invite them to talk.",
}

function ParagraphsCard({
  draft,
  update,
  announce,
  words,
  onRewrite,
}: {
  draft: LetterSnapshot
  update: Update
  announce: (m: string) => void
  words: number
  /** Set once the job is analyzed. */
  onRewrite?: (paragraphId: string, request: string) => Promise<string | null>
}) {
  const [rewriting, setRewriting] = useState<{ id: string; number: number } | null>(null)
  const total = draft.paragraphs.length
  const setParagraphs = (fn: (ps: LetterParagraph[]) => LetterParagraph[]) => update((d) => ({ ...d, paragraphs: fn(d.paragraphs) }))

  function move(index: number, by: -1 | 1) {
    const target = index + by
    setParagraphs((ps) => {
      const next = [...ps]
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
    announce(`Moved paragraph ${index + 1} ${by < 0 ? "up" : "down"} to position ${target + 1}.`)
    requestAnimationFrame(() => document.getElementById(`paragraph-${draft.paragraphs[index].id}-${by < 0 ? "up" : "down"}`)?.focus())
  }

  return (
    <Card id="paragraphs" title="Paragraphs" action={<p className="text-sm font-bold text-pow-dark-grey">{words} words</p>}>
      <p className="text-xs font-semibold text-pow-muted">
        Most cover letters run 250–400 words. Blank paragraphs are left out of the PDF and the copied text.
      </p>
      <ol className="flex flex-col gap-4">
        {draft.paragraphs.map((p, i) => (
          <li key={p.id} className="flex flex-col gap-2 border-2 border-pow-light-grey p-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`paragraph-${p.id}-role`}>Paragraph {i + 1}</Label>
                <NativeSelect
                  id={`paragraph-${p.id}-role`}
                  value={p.role}
                  onChange={(e) => {
                    const role = e.target.value as ParagraphRole
                    setParagraphs((ps) => ps.map((x) => (x.id === p.id ? { ...x, role } : x)))
                  }}
                >
                  {PARAGRAPH_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="flex gap-1">
                {onRewrite && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Rewrite paragraph ${i + 1} with AI`}
                    title="Rewrite with AI"
                    onClick={() => setRewriting({ id: p.id, number: i + 1 })}
                  >
                    <SparklesIcon aria-hidden />
                  </Button>
                )}
                <Button
                  id={`paragraph-${p.id}-up`}
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Move paragraph ${i + 1} up`}
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUpIcon aria-hidden />
                </Button>
                <Button
                  id={`paragraph-${p.id}-down`}
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Move paragraph ${i + 1} down`}
                  disabled={i === total - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDownIcon aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Delete paragraph ${i + 1}`}
                  onClick={() => {
                    setParagraphs((ps) => ps.filter((x) => x.id !== p.id))
                    announce(`Deleted paragraph ${i + 1}.`)
                    requestAnimationFrame(() => document.getElementById("add-paragraph")?.focus())
                  }}
                >
                  <Trash2Icon aria-hidden />
                </Button>
              </div>
            </div>
            <Label htmlFor={`paragraph-${p.id}-text`} className="sr-only">
              Paragraph {i + 1} text
            </Label>
            <Textarea
              id={`paragraph-${p.id}-text`}
              value={p.text}
              maxLength={MAX_TEXT}
              rows={4}
              placeholder={PROMPTS[p.role]}
              onChange={(e) => {
                const text = e.target.value
                setParagraphs((ps) => ps.map((x) => (x.id === p.id ? { ...x, text, edited: x.sources.length > 0 || x.edited } : x)))
              }}
            />
          </li>
        ))}
      </ol>
      {!onRewrite && total > 0 && (
        <p className="text-xs font-semibold text-pow-muted">
          To have AI write or rewrite paragraphs, analyze the job description in AI draft.
        </p>
      )}
      {onRewrite && (
        <RewriteDialog
          target={rewriting}
          onClose={() => setRewriting(null)}
          onSubmit={async (request) => {
            if (!rewriting) return null
            return onRewrite(rewriting.id, request)
          }}
        />
      )}
      {total < MAX_PARAGRAPHS && (
        <Button
          id="add-paragraph"
          variant="outline"
          className="self-start"
          onClick={() => {
            const added = paragraph(total === 0 ? "opening" : "body")
            // New body paragraphs go before the closing one.
            setParagraphs((ps) => {
              const closing = ps.findLastIndex((x) => x.role === "closing")
              if (added.role === "body" && closing >= 0) return [...ps.slice(0, closing), added, ...ps.slice(closing)]
              return [...ps, added]
            })
            announce("Added a paragraph.")
            requestAnimationFrame(() => document.getElementById(`paragraph-${added.id}-text`)?.focus())
          }}
        >
          <PlusIcon aria-hidden /> Add paragraph
        </Button>
      )}
    </Card>
  )
}

function RewriteDialog({
  target,
  onClose,
  onSubmit,
}: {
  target: { id: string; number: number } | null
  onClose: () => void
  onSubmit: (request: string) => Promise<string | null>
}) {
  const [request, setRequest] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <Dialog
      open={target !== null}
      onOpenChange={(open) => {
        if (open || busy) return
        onClose()
        setRequest("")
        setError(null)
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl font-normal uppercase">Rewrite paragraph {target?.number}</DialogTitle>
          <DialogDescription className="font-medium text-pow-dark-grey">
            Rewrites it from your ticked highlights, keeping the rest of the letter in mind. You can undo it.
          </DialogDescription>
        </DialogHeader>
        <form
          id="rewrite-form"
          className="flex flex-col gap-2"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            setError(null)
            const message = await onSubmit(request)
            setBusy(false)
            if (message) {
              setError(message)
              return
            }
            onClose()
            setRequest("")
          }}
        >
          <Label htmlFor="rewrite-request">
            What to change <span className="text-xs font-semibold text-pow-muted">(optional)</span>
          </Label>
          <Input
            id="rewrite-request"
            value={request}
            maxLength={300}
            placeholder="e.g. Shorter, and lead with the checkout result"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "rewrite-error" : undefined}
            onChange={(e) => setRequest(e.target.value)}
          />
          {error && (
            <p id="rewrite-error" role="alert" className="flex items-start gap-2 text-sm font-bold">
              <span aria-hidden className="mt-1 inline-block size-2.5 shrink-0 bg-pow-red" />
              {error}
            </p>
          )}
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="rewrite-form" disabled={busy}>
            <SparklesIcon aria-hidden /> {busy ? "Rewriting…" : "Rewrite"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ClosingCard({ draft, update }: { draft: LetterSnapshot; update: Update }) {
  return (
    <Card id="closing" title="Sign-off">
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          id="letter-signoff"
          label="Sign-off"
          value={draft.signOff}
          placeholder="e.g. Kind regards,"
          onChange={(signOff) => update((d) => ({ ...d, signOff }))}
        />
        <TextField
          id="letter-signature"
          label="Signature"
          value={draft.signature}
          autoComplete="name"
          onChange={(signature) => update((d) => ({ ...d, signature }))}
        />
      </div>
    </Card>
  )
}

function EditorSkeleton() {
  return (
    <div className="flex flex-col gap-6" role="status" aria-busy="true" aria-label="Loading letter">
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
