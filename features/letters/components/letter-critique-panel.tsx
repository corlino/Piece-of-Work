"use client"

import { useState } from "react"
import { SparklesIcon } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { AIRequestError } from "@/features/ai/api/ai"
import { announceSwitch, Busy, Panel } from "@/features/ai/components/ai-panel"
import { ScoreReport } from "@/features/ai/components/critique-view"
import { ProviderTag } from "@/features/ai/components/usage-meter"
import { formatDateTime } from "@/features/jobs/lib/dates"

import { useCritiqueLetter, useLatestLetterCritique } from "../api/ai"
import { useLetterVersions, type Letter } from "../api/letters"
import { LETTER_CATEGORY_LABEL, LETTER_OVERALL_METHOD, type LetterCritiqueResult } from "../lib/critique"
import type { LetterSnapshot } from "../lib/snapshot"

export type SaveForCritique = (note: string) => Promise<{ ok: true; versionNo: number } | { ok: false; error: string }>
export type RewriteInput = { request: string; suggestion?: string; sources?: string[] }
export type RewriteOutcome = { ok: true; text: string; undo: () => void } | { ok: false; error: string }
export type RewriteWith = (paragraphId: string, input: RewriteInput) => Promise<RewriteOutcome>

/** The Manifestos letter critique (PRD 8): scores a saved version against the job's analysis. */
export function LetterCritiquePanel({
  letter,
  draft,
  analysed,
  unavailable,
  writing,
  saveVersion,
  onRewrite,
}: {
  letter: Letter
  draft: LetterSnapshot
  analysed: boolean
  unavailable: boolean
  /** A whole draft is being written: what would be critiqued is about to change. */
  writing: boolean
  saveVersion: SaveForCritique
  onRewrite?: RewriteWith
}) {
  const latest = useLatestLetterCritique(letter.id)
  const critique = useCritiqueLetter(letter.id)
  const versions = useLetterVersions(letter.id)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function run(versionNo: number | null) {
    setError(null)
    let n = versionNo
    if (n === null) {
      setSaving(true)
      const saved = await saveVersion("Before AI critique")
      setSaving(false)
      if (!saved.ok) {
        setError(saved.error)
        return
      }
      n = saved.versionNo
    }
    try {
      const res = await critique.mutateAsync(n)
      announceSwitch(res.notices)
      toast.success(`Critique of version ${n} ready.`)
    } catch (e) {
      setError(e instanceof AIRequestError ? e.message : "Couldn't critique the letter. Try again.")
    }
  }

  const latestVersion = versions.data?.[0]?.version_no ?? null
  const data = latest.data
  const busy = saving || critique.isPending || writing

  return (
    <Panel
      id="ai-critique-heading"
      title="Letter critique"
      aside={data && <ProviderTag provider={data.provider} model={data.model} />}
    >
      <p className="text-sm font-medium text-pow-dark-grey">
        Scores a saved version against this job&apos;s requirements, with specific changes to make.
      </p>
      {!analysed ? (
        <p className="text-sm font-bold">Analyze the job description first.</p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button disabled={busy || unavailable} onClick={() => void run(null)}>
            <SparklesIcon aria-hidden /> Save version and critique
          </Button>
          {latestVersion !== null && (
            <Button variant="outline" disabled={busy || unavailable} onClick={() => void run(latestVersion)}>
              Critique version {latestVersion}
            </Button>
          )}
          {critique.isPending && <Busy label="Critiquing… this can take up to a minute." />}
        </div>
      )}
      {error && (
        <p role="alert" className="flex items-start gap-2 text-sm font-bold">
          <span aria-hidden className="mt-1 inline-block size-2.5 shrink-0 bg-pow-red" />
          {error}
        </p>
      )}
      {data && (
        <>
          <p className="text-xs font-semibold text-pow-dark-grey">
            Critiqued {formatDateTime(data.created_at)}. Changes to the draft since then aren&apos;t reflected.
          </p>
          <ScoreReport
            key={data.id}
            result={data.result}
            labels={LETTER_CATEGORY_LABEL}
            overallMethod={LETTER_OVERALL_METHOD}
            subject="letter"
            recommendationAction={
              onRewrite
                ? (i) => (
                    <SuggestionActions
                      recommendation={data.result.recommendations[i]}
                      draft={draft}
                      disabled={unavailable || writing}
                      onRewrite={onRewrite}
                    />
                  )
                : undefined
            }
          >
            <p className="text-sm font-bold">{data.result.wordCount} words in the paragraphs.</p>
            {data.result.checks.length > 0 && (
              <div className="flex flex-col gap-1 border-2 border-pow-black bg-pow-off-white p-3 text-sm">
                <p className="font-extrabold">Check before you send it:</p>
                <ul className="list-disc pl-5 font-medium">
                  {data.result.checks.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </div>
            )}
          </ScoreReport>
        </>
      )}
    </Panel>
  )
}

type Recommendation = LetterCritiqueResult["recommendations"][number]

type ActionState = { status: "idle" } | { status: "busy" } | { status: "error"; error: string } | { status: "done"; undo: () => void; text: string }

const shorten = (text: string) => (text.length > 220 ? `${text.slice(0, 217).trimEnd()}…` : text)

/**
 * "Rewrite paragraph N with this" under a suggestion: the paragraph rewrite, with the
 * suggestion (and the library rows it names) sent along. The new text shows here, with Undo.
 */
function SuggestionActions({
  recommendation,
  draft,
  disabled,
  onRewrite,
}: {
  recommendation: Recommendation
  draft: LetterSnapshot
  disabled: boolean
  onRewrite: RewriteWith
}) {
  const [states, setStates] = useState<Record<string, ActionState>>({})
  const targets = recommendation.paragraphIds
    .map((id) => ({ id, index: draft.paragraphs.findIndex((p) => p.id === id) }))
    .filter((t) => t.index >= 0 && draft.paragraphs[t.index].text.trim())
  if (recommendation.paragraphIds.length === 0) return null
  if (targets.length === 0)
    return <p className="mt-2 text-xs font-semibold text-pow-dark-grey">That paragraph is no longer in the letter.</p>

  const busy = Object.values(states).some((s) => s.status === "busy")
  const set = (id: string, state: ActionState) => setStates((all) => ({ ...all, [id]: state }))

  async function run(id: string) {
    set(id, { status: "busy" })
    const res = await onRewrite(id, { request: "", suggestion: recommendation.text, sources: recommendation.sources })
    set(id, res.ok ? { status: "done", undo: res.undo, text: res.text } : { status: "error", error: res.error })
  }

  return (
    <div className="mt-3 flex flex-col gap-2">
      {targets.map(({ id, index }) => {
        const stored = states[id] ?? { status: "idle" }
        const current = draft.paragraphs[index].text
        // Undone from the toast, or edited since: back to the button.
        const state: ActionState = stored.status === "done" && stored.text !== current ? { status: "idle" } : stored
        const number = index + 1
        if (state.status === "done")
          return (
            <div key={id} className="flex flex-col gap-2 border-l-3 border-pow-red pl-2">
              <p className="text-xs font-bold">Paragraph {number} now reads:</p>
              <p className="text-xs font-medium">{shorten(current)}</p>
              <Button
                variant="outline"
                size="sm"
                className="self-start"
                onClick={() => {
                  state.undo()
                  set(id, { status: "idle" })
                }}
              >
                Undo<span className="sr-only"> the rewrite of paragraph {number}</span>
              </Button>
            </div>
          )
        return (
          <div key={id} className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" disabled={disabled || busy} onClick={() => void run(id)}>
                <SparklesIcon aria-hidden /> Rewrite paragraph {number} with this
              </Button>
              {state.status === "busy" && <Busy label="Rewriting…" />}
            </div>
            {state.status === "error" && (
              <p role="alert" className="flex items-start gap-2 text-xs font-bold">
                <span aria-hidden className="mt-1 inline-block size-2 shrink-0 bg-pow-red" />
                {state.error}
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}
