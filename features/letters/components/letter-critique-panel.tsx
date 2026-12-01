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
import { LETTER_CATEGORY_LABEL, LETTER_OVERALL_METHOD } from "../lib/critique"

export type SaveForCritique = (note: string) => Promise<{ ok: true; versionNo: number } | { ok: false; error: string }>

/** Manifesto's letter critique (PRD 8): scores a saved version against the job's analysis. */
export function LetterCritiquePanel({
  letter,
  analysed,
  unavailable,
  saveVersion,
}: {
  letter: Letter
  analysed: boolean
  unavailable: boolean
  saveVersion: SaveForCritique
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
  const busy = saving || critique.isPending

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
          <ScoreReport result={data.result} labels={LETTER_CATEGORY_LABEL} overallMethod={LETTER_OVERALL_METHOD} subject="letter">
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
