"use client"

import { useId, useMemo, useState } from "react"
import Link from "next/link"
import { RotateCcwIcon, SparklesIcon, XIcon } from "lucide-react"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { AIRequestError, useAIStatus, useAIUsage, useAnalysis, useSynonyms } from "@/features/ai/api/ai"
import { announceSwitch, Busy, Panel } from "@/features/ai/components/ai-panel"
import { ProviderTag, QuotaBanner, UsageMeter } from "@/features/ai/components/usage-meter"
import { createMatcher } from "@/features/ai/lib/match"
import type { AnalysisResult } from "@/features/ai/lib/schemas"
import { normalizeJobDescription } from "@/features/ai/lib/text"
import { useJobs } from "@/features/jobs/api/jobs"
import { useLibraryEntries, useSkills } from "@/features/library/api/library"
import type { LibraryEntry, Skill } from "@/features/library/lib/types"
import { plural } from "@/features/resumes/components/collapse-button"
import { entryFields, libraryItemsInOrder } from "@/features/resumes/lib/build"

import { useAnalyzeLetter, useDraftLetter } from "../api/ai"
import type { Letter } from "../api/letters"
import {
  countPicks,
  EMPTY_PICKS,
  LENGTH,
  LENGTHS,
  postingFacts,
  researchFacts,
  suggestPicks,
  TONE,
  TONES,
  type Length,
  type Picks,
  type Tone,
} from "../lib/ai"
import type { LetterParagraph, LetterResearch, LetterSnapshot } from "../lib/snapshot"
import { LetterCritiquePanel, type RewriteWith, type SaveForCritique } from "./letter-critique-panel"

const checkbox = "mt-0.5 size-5 shrink-0 accent-pow-red"

export type AIChoices = { picks: Picks | null; tone: Tone; length: Length }

export const DEFAULT_CHOICES: AIChoices = { picks: null, tone: "professional", length: "standard" }

/**
 * The library highlights the AI writes from: the person's own ticks, or the
 * suggestion worked out from the analysis until they change one.
 */
export function useLetterPicks(letter: Letter, choices: AIChoices) {
  const analysis = useAnalysis(letter.analysis_id)
  const entries = useLibraryEntries()
  const skills = useSkills()
  const synonyms = useSynonyms()
  const result = analysis.data?.result
  const suggested = useMemo(
    () =>
      result && entries.data && skills.data
        ? suggestPicks(result, entries.data, skills.data, createMatcher(synonyms.data?.map((g) => g.terms) ?? []))
        : null,
    [result, entries.data, skills.data, synonyms.data],
  )
  return { picks: choices.picks ?? suggested ?? EMPTY_PICKS, suggested, result, analysis, entries, skills }
}

/** The Manifestos AI panel (PRD 8): job analysis, highlights to draw on, tone and length, and the critique. */
export function LetterAIPanel({
  letter,
  draft,
  choices,
  setChoices,
  onDraft,
  onResearch,
  saveVersion,
  onRewrite,
}: {
  letter: Letter
  draft: LetterSnapshot
  choices: AIChoices
  setChoices: (fn: (c: AIChoices) => AIChoices) => void
  onDraft: (paragraphs: LetterParagraph[]) => void
  /** Company research is part of the letter, so it autosaves with it. */
  onResearch: (research: LetterResearch) => void
  saveVersion: SaveForCritique
  /** Set once the job is analyzed. */
  onRewrite?: RewriteWith
}) {
  const status = useAIStatus()
  const usage = useAIUsage()
  const { picks, suggested, result, analysis, entries, skills } = useLetterPicks(letter, choices)
  const write = useDraftLetter(letter.id)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])

  const configured = status.data ? status.data.providers.length > 0 : undefined
  const unavailable = configured === false || (usage.data ? usage.data.next === null : false)
  const hasText = draft.paragraphs.some((p) => p.text.trim())

  async function run() {
    setError(null)
    setWarnings([])
    try {
      const res = await write.mutateAsync({ picks, tone: choices.tone, length: choices.length, research: draft.research })
      announceSwitch(res.notices)
      onDraft(res.paragraphs)
      setWarnings(res.warnings)
      toast.success(`Draft written: ${res.paragraphs.length} paragraphs. Read it through and make it yours.`)
    } catch (e) {
      setError(e instanceof AIRequestError ? e.message : "Couldn't write the draft. Try again.")
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <QuotaBanner quota={usage.data} configured={configured} />
      <JobPanel letter={letter} result={result} loading={analysis.isPending && Boolean(letter.analysis_id)} unavailable={unavailable} />

      <Panel
        id="ai-highlights-heading"
        title="Highlights"
        aside={
          <span className="text-sm font-bold text-pow-dark-grey">
            {plural(picks.itemIds.length, "point")} · {plural(picks.skillIds.length, "skill")}
          </span>
        }
      >
        {!result ? (
          <p className="text-sm font-bold">Analyze the job description first.</p>
        ) : entries.isPending || skills.isPending ? (
          <Busy label="Loading your library…" />
        ) : entries.isError || skills.isError ? (
          <p role="alert" className="text-sm font-bold">
            Couldn&apos;t load your library.
          </p>
        ) : (
          <HighlightPicker
            entries={entries.data}
            skills={skills.data}
            picks={picks}
            onChange={(next) => setChoices((c) => ({ ...c, picks: next }))}
            onReset={suggested ? () => setChoices((c) => ({ ...c, picks: null })) : undefined}
          />
        )}
      </Panel>

      <CompanyResearch result={result} research={draft.research} company={draft.recipient.company.trim() || letter.jobs?.company || ""} onChange={onResearch} />

      <Panel id="ai-draft-heading" title="Write the draft">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ai-tone">Tone</Label>
            <NativeSelect id="ai-tone" value={choices.tone} onChange={(e) => setChoices((c) => ({ ...c, tone: e.target.value as Tone }))}>
              {TONES.map((t) => (
                <option key={t} value={t}>
                  {TONE[t].label}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ai-length">Length</Label>
            <NativeSelect id="ai-length" value={choices.length} onChange={(e) => setChoices((c) => ({ ...c, length: e.target.value as Length }))}>
              {LENGTHS.map((l) => (
                <option key={l} value={l}>
                  {LENGTH[l].label} ({LENGTH[l].words[0]}–{LENGTH[l].words[1]} words)
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
        <p className="text-xs font-semibold text-pow-dark-grey">
          Writes from the ticked highlights and your company research only, and flags any number that isn&apos;t in
          them. Sends the job description, those highlights and the research (never your contact details) to the AI
          provider.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            disabled={!result || countPicks(picks) === 0 || write.isPending || unavailable}
            onClick={() => (hasText ? setConfirming(true) : void run())}
          >
            <SparklesIcon aria-hidden /> {hasText ? "Rewrite the whole draft" : "Write draft"}
          </Button>
          {write.isPending && <Busy label="Writing… this can take up to a minute." />}
        </div>
        {result && countPicks(picks) === 0 && <p className="text-sm font-bold">Tick at least one highlight to write from.</p>}
        {error && (
          <p role="alert" className="flex items-start gap-2 text-sm font-bold">
            <span aria-hidden className="mt-1 inline-block size-2.5 shrink-0 bg-pow-red" />
            {error}
          </p>
        )}
        {warnings.length > 0 && (
          <div role="alert" className="flex flex-col gap-1 border-2 border-pow-black bg-pow-off-white p-3 text-sm">
            <p className="font-extrabold">Check before you send it:</p>
            <ul className="list-disc pl-5 font-medium">
              {warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
        )}
        {usage.data && <UsageMeter quota={usage.data} />}
      </Panel>

      <LetterCritiquePanel
        letter={letter}
        draft={draft}
        analysed={Boolean(result)}
        unavailable={unavailable}
        writing={write.isPending}
        saveVersion={saveVersion}
        onRewrite={onRewrite}
      />

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Replace the paragraphs?</AlertDialogTitle>
            <AlertDialogDescription className="font-medium text-pow-dark-grey">
              The new draft replaces every paragraph. The header, recipient, greeting and sign-off stay. Save a version
              first if you want to keep the current text.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void run()}>Replace paragraphs</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function JobPanel({
  letter,
  result,
  loading,
  unavailable,
}: {
  letter: Letter
  result: AnalysisResult | undefined
  loading: boolean
  unavailable: boolean
}) {
  const jobs = useJobs()
  const job = jobs.data?.find((j) => j.id === letter.job_id)
  const analyze = useAnalyzeLetter(letter.id)
  const fieldId = useId()
  const [typed, setTyped] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const jobDescription = letter.job_id ? (job?.description?.trim() ?? "") : ""
  const usesJob = Boolean(jobDescription)
  const pasted = typed ?? result?.jobDescription ?? ""
  const description = usesJob ? jobDescription : pasted.trim()
  const changed = Boolean(result && description && result.jobDescription !== normalizeJobDescription(description))
  // Analyses from before company facts were read can be run again to find them.
  const older = Boolean(result && result.extraction.company === undefined)

  async function run() {
    setError(null)
    try {
      const res = await analyze.mutateAsync({ jobDescription: usesJob ? undefined : pasted })
      announceSwitch(res.notices)
      if (res.warning) toast.error(res.warning)
      else toast.success(res.notices.length === 0 ? "Used the saved analysis of this job." : "Analysis ready.")
    } catch (e) {
      setError(e instanceof AIRequestError ? e.message : "Couldn't analyze the job description. Try again.")
    }
  }

  return (
    <Panel
      id="ai-job-heading"
      title="Job description"
      aside={result && <ProviderTag provider={result.extractedBy.provider} model={result.extractedBy.model} />}
    >
      {usesJob ? (
        <p className="text-sm font-semibold">
          Uses the description saved with{" "}
          <Link href={`/jobs/${letter.job_id}`} className="underline decoration-2 underline-offset-4 hover:decoration-pow-red">
            {job?.title} · {job?.company}
          </Link>
          .
        </p>
      ) : (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={fieldId}>Job description</Label>
          <Textarea
            id={fieldId}
            value={pasted}
            rows={8}
            maxLength={20_000}
            aria-describedby={`${fieldId}-hint`}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="Paste the full posting: requirements, responsibilities, nice-to-haves."
          />
          <p id={`${fieldId}-hint`} className="text-xs font-semibold text-pow-muted">
            {letter.job_id
              ? "The linked job has no description saved, so paste it here."
              : "Link a job in Letter details to use its saved description instead."}
          </p>
        </div>
      )}
      {(!result || changed || older) && (
        <div className="flex flex-wrap items-center gap-2">
          <Button disabled={analyze.isPending || unavailable || description.length === 0} onClick={() => void run()}>
            <SparklesIcon aria-hidden /> {!result ? "Analyze job description" : changed ? "Analyze the new description" : "Analyze again for company facts"}
          </Button>
          {analyze.isPending && <Busy label="Analyzing… this can take up to a minute." />}
        </div>
      )}
      {!result && (
        <p className="text-xs font-semibold text-pow-dark-grey">
          If a resume for this job was already analyzed, the same analysis is reused at no cost.
        </p>
      )}
      {changed && !analyze.isPending && <p className="text-sm font-bold">The job description changed since this analysis.</p>}
      {error && (
        <p role="alert" className="flex items-start gap-2 text-sm font-bold">
          <span aria-hidden className="mt-1 inline-block size-2.5 shrink-0 bg-pow-red" />
          {error}
        </p>
      )}
      {loading ? (
        <Busy label="Loading the last analysis…" />
      ) : result ? (
        <div className="flex flex-col gap-2 border-t-2 border-pow-black pt-3">
          <p className="font-extrabold">{result.extraction.role}</p>
          <p className="text-sm font-semibold text-pow-dark-grey">
            {result.extraction.essential.length} essential requirements · {result.extraction.preferred.length} preferred ·{" "}
            {result.extraction.keywords.length} keywords
          </p>
          {result.extraction.essential.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer text-xs font-bold underline decoration-2 underline-offset-4">
                Show the essential requirements
              </summary>
              <ul className="mt-2 list-disc pl-5 font-medium">
                {result.extraction.essential.map((r) => (
                  <li key={r.id}>{r.text}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      ) : null}
    </Panel>
  )
}

/** "Why this company": facts from the posting to tick, and the person's own reasons (PRD 8). */
function CompanyResearch({
  result,
  research,
  company,
  onChange,
}: {
  result: AnalysisResult | undefined
  research: LetterResearch
  company: string
  onChange: (research: LetterResearch) => void
}) {
  const angleId = useId()
  const extraction = result?.extraction
  const ticked = researchFacts(research, extraction)
  // The posting's facts, plus any ticked ones carried over from another letter that it no longer lists.
  const facts = [...new Set([...postingFacts(extraction), ...ticked])]
  const name = company || "this company"
  const empty = ticked.length === 0 && !research.angle.trim()

  return (
    <Panel
      id="ai-company-heading"
      title="Why this company"
      aside={
        <span className="text-sm font-bold text-pow-dark-grey">
          {plural(ticked.length, "fact")}
          {research.angle.trim() ? " · your notes" : ""}
        </span>
      }
    >
      <p className="text-sm font-medium text-pow-dark-grey">
        Recruiters look for signs you know {name}. The draft ties one of these to your experience, and says nothing about
        the company that isn&apos;t here or in the posting.
      </p>
      {!result ? (
        <p className="text-sm font-bold">Analyze the job description to find what the posting says about {name}.</p>
      ) : extraction?.company === undefined && facts.length === 0 ? (
        <p className="text-sm font-bold">This analysis is older. Analyze again (above) to find what the posting says about {name}.</p>
      ) : facts.length === 0 ? (
        <p className="text-sm font-semibold text-pow-muted">The posting doesn&apos;t say much about {name}, so add what you know below.</p>
      ) : (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-bold">From the posting</legend>
          {facts.map((fact) => (
            <label key={fact} className="flex items-start gap-3 text-sm font-medium">
              <input
                type="checkbox"
                className={checkbox}
                checked={ticked.includes(fact)}
                onChange={() => onChange({ ...research, facts: toggle(ticked, fact) })}
              />
              {fact}
            </label>
          ))}
          {research.facts !== null && postingFacts(extraction).length > 0 && (
            <Button size="sm" variant="outline" className="self-start" onClick={() => onChange({ ...research, facts: null })}>
              <RotateCcwIcon aria-hidden /> Use suggestions
            </Button>
          )}
        </fieldset>
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={angleId}>What you know or like about {name}</Label>
        <Textarea
          id={angleId}
          value={research.angle}
          rows={4}
          maxLength={1_500}
          aria-describedby={`${angleId}-hint`}
          onChange={(e) => onChange({ ...research, angle: e.target.value })}
          placeholder="I use their product every day and… · Their recent launch of… · I met their design lead at…"
        />
        <p id={`${angleId}-hint`} className="text-xs font-semibold text-pow-muted">
          Your own research and reasons: a product you use, something they launched, their mission, someone you met. Only
          what&apos;s true: the draft repeats it. Saved with this letter, and copied to your next letter for the same job.
        </p>
      </div>
      {result && empty && <p className="text-sm font-bold">With nothing here, the draft won&apos;t say why {name}.</p>}
    </Panel>
  )
}

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

function HighlightPicker({
  entries,
  skills,
  picks,
  onChange,
  onReset,
}: {
  entries: LibraryEntry[]
  skills: Skill[]
  picks: Picks
  onChange: (picks: Picks) => void
  onReset?: () => void
}) {
  const relevant = entries.filter((e) => e.category !== "summary" && libraryItemsInOrder(e).length > 0)
  const picked = (e: LibraryEntry) => picks.entryIds.includes(e.id) || libraryItemsInOrder(e).some((i) => picks.itemIds.includes(i.id))
  // Entries with ticks come first and start open. Both are fixed when the list
  // first shows, so nothing jumps or closes while boxes are being ticked.
  const [initial] = useState(() => {
    const open = relevant.filter(picked).map((e) => e.id)
    return { open: new Set(open), rank: new Map([...open, ...relevant.map((e) => e.id)].map((id, i, all) => [id, all.indexOf(id)])) }
  })
  const shown = [...relevant].sort((a, b) => (initial.rank.get(a.id) ?? Infinity) - (initial.rank.get(b.id) ?? Infinity))

  if (relevant.length === 0 && skills.length === 0) {
    return (
      <p className="text-sm font-semibold text-pow-muted">
        Your library is empty. Add experience in{" "}
        <Link href="/library" className="underline">
          Panopticon
        </Link>{" "}
        first; the AI only writes from what&apos;s there.
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm font-medium text-pow-dark-grey">
        Ticked from the job analysis: the points and skills that best match what it asks for. The draft uses only what&apos;s
        ticked; three to six strong points works best.
      </p>
      <div className="flex flex-wrap gap-2">
        {onReset && (
          <Button size="sm" variant="outline" onClick={onReset}>
            <RotateCcwIcon aria-hidden /> Use suggestions
          </Button>
        )}
        <Button size="sm" variant="ghost" disabled={countPicks(picks) === 0} onClick={() => onChange(EMPTY_PICKS)}>
          <XIcon aria-hidden /> Clear all
        </Button>
      </div>
      <ul className="flex flex-col gap-2">
        {shown.map((entry) => {
          const f = entryFields(entry)
          const items = libraryItemsInOrder(entry)
          const ticked = items.filter((i) => picks.itemIds.includes(i.id)).length
          return (
            <li key={entry.id} className="border-2 border-pow-black bg-pow-white">
              <details open={initial.open.has(entry.id)}>
                <summary className="cursor-pointer p-3 text-sm">
                  <span className="font-extrabold">{f.title}</span>
                  {f.organization && <span className="font-semibold"> · {f.organization}</span>}
                  <span className="ml-2 text-xs font-bold text-pow-dark-grey">
                    {ticked}/{items.length}
                  </span>
                </summary>
                <ul className="flex flex-col gap-2 border-t-2 border-pow-light-grey p-3">
                  {items.map((item) => (
                    <li key={item.id}>
                      <label className="flex items-start gap-3 text-sm font-medium">
                        <input
                          type="checkbox"
                          className={checkbox}
                          checked={picks.itemIds.includes(item.id)}
                          onChange={() => {
                            const itemIds = toggle(picks.itemIds, item.id)
                            const keepEntry = items.some((i) => itemIds.includes(i.id))
                            const entryIds = keepEntry
                              ? [...new Set([...picks.entryIds, entry.id])]
                              : picks.entryIds.filter((id) => id !== entry.id)
                            onChange({ ...picks, itemIds, entryIds })
                          }}
                        />
                        {item.text}
                      </label>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          )
        })}
      </ul>
      {skills.length > 0 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-bold">Skills</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {skills.map((s) => (
              <label key={s.id} className="flex items-start gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  className={checkbox}
                  checked={picks.skillIds.includes(s.id)}
                  onChange={() => onChange({ ...picks, skillIds: toggle(picks.skillIds, s.id) })}
                />
                {s.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  )
}
