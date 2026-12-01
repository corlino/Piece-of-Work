"use client"

import { useId, useState } from "react"
import Link from "next/link"
import { RefreshCwIcon, SparklesIcon } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useJobs } from "@/features/jobs/api/jobs"
import { useBuilder } from "@/features/resumes/components/builder-context"
import { useResumeVersions, type Resume } from "@/features/resumes/api/resumes"
import { formatDateTime } from "@/features/jobs/lib/dates"

import {
  AIRequestError,
  useAIStatus,
  useAIUsage,
  useAnalysis,
  useAnalyze,
  useCritique,
  useLatestCritique,
  useSynonyms,
  type Notice,
} from "../api/ai"
import { libraryFingerprint } from "../lib/context"
import { normalizeJobDescription } from "../lib/text"
import { AnalysisView } from "./analysis-view"
import { CritiqueView } from "./critique-view"
import { ProviderTag, QuotaBanner, UsageMeter } from "./usage-meter"

type SaveVersion = (note: string) => Promise<{ ok: true; versionNo: number } | { ok: false; error: string }>

export function announceSwitch(notices: Notice[]) {
  if (notices.some((n) => n.switched)) {
    toast("Gemini's free daily limit is used up. Groq is handling AI requests until midnight Pacific time.")
  }
}

export function Panel({ title, id, children, aside }: { title: string; id: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 border-2 border-pow-black bg-pow-white p-4 shadow-brutal-sm md:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={id} className="text-xl font-extrabold">
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  )
}

export function Busy({ label }: { label: string }) {
  return (
    <p role="status" className="flex items-center gap-2 text-sm font-bold">
      <span aria-hidden className="inline-block size-2.5 animate-pulse bg-pow-red" />
      {label}
    </p>
  )
}

/** The builder's AI panel (PRD 6, 7; TAD 7.4): analysis, recommendations, critique. */
export function AIPanel({ resume, saveVersion }: { resume: Resume; saveVersion: SaveVersion }) {
  const { library } = useBuilder()
  const jobs = useJobs()
  const job = { data: jobs.data?.find((j) => j.id === resume.job_id) }
  const status = useAIStatus()
  const usage = useAIUsage()
  const synonyms = useSynonyms()
  const analysis = useAnalysis(resume.analysis_id)
  const analyze = useAnalyze(resume.id)
  const latestCritique = useLatestCritique(resume.id)
  const critique = useCritique(resume.id)
  const versions = useResumeVersions(resume.id)
  const fieldId = useId()

  const jobDescription = resume.job_id ? (job.data?.description?.trim() ?? "") : ""
  const usesJob = Boolean(jobDescription)
  // Until edited, the paste box shows the description last analysed.
  const [typed, setTyped] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [critiqueError, setCritiqueError] = useState<string | null>(null)
  const result = analysis.data?.result

  const pasted = typed ?? result?.jobDescription ?? ""

  const description = usesJob ? jobDescription : pasted.trim()
  const descriptionChanged = Boolean(result && description && result.jobDescription !== normalizeJobDescription(description))
  const libraryChanged = Boolean(result && result.libraryHash !== libraryFingerprint(library.entries, library.skills))
  const configured = status.data ? status.data.providers.length > 0 : undefined
  const unavailable = configured === false || (usage.data ? usage.data.next === null : false)

  async function run(refresh: boolean) {
    setError(null)
    try {
      const res = await analyze.mutateAsync({ jobDescription: usesJob ? undefined : pasted, refresh })
      announceSwitch(res.notices)
      if (res.warning) toast.error(res.warning)
      else toast.success(res.notices.length === 0 ? "Analysis is up to date." : "Analysis ready.")
    } catch (e) {
      setError(e instanceof AIRequestError ? e.message : "Couldn't analyze the job description. Try again.")
    }
  }

  async function runCritique(versionNo: number | null) {
    setCritiqueError(null)
    let n = versionNo
    if (n === null) {
      const saved = await saveVersion("Before AI critique")
      if (!saved.ok) {
        setCritiqueError(saved.error)
        return
      }
      n = saved.versionNo
    }
    try {
      const res = await critique.mutateAsync(n)
      announceSwitch(res.notices)
      toast.success(`Critique of version ${n} ready.`)
    } catch (e) {
      setCritiqueError(e instanceof AIRequestError ? e.message : "Couldn't critique the resume. Try again.")
    }
  }

  const latestVersion = versions.data?.[0]?.version_no ?? null
  const critiqueData = latestCritique.data

  return (
    <div className="flex flex-col gap-5">
      <QuotaBanner quota={usage.data} configured={configured} />

      <Panel
        id="ai-analysis-heading"
        title="Job description analysis"
        aside={analysis.data && <ProviderTag provider={analysis.data.result.extractedBy.provider} model={analysis.data.result.extractedBy.model} />}
      >
        {usesJob ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold">
              Uses the description saved with{" "}
              <Link href={`/jobs/${resume.job_id}`} className="underline decoration-2 underline-offset-4 hover:decoration-pow-red">
                {job.data?.title} · {job.data?.company}
              </Link>
              .
            </p>
            <details className="text-sm">
              <summary className="cursor-pointer text-xs font-bold underline decoration-2 underline-offset-4">Show the job description</summary>
              <p className="mt-2 max-h-64 overflow-y-auto border-l-3 border-pow-black pl-3 font-medium whitespace-pre-line">{jobDescription}</p>
            </details>
          </div>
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
              {resume.job_id
                ? "The linked job has no description saved, so paste it here."
                : "Link a job in Resume details to use its saved description instead."}
            </p>
          </div>
        )}

        <p className="text-xs font-semibold text-pow-dark-grey">
          Sends the job description and your library text (never your contact details) to the AI provider.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          {!result || descriptionChanged ? (
            <Button disabled={analyze.isPending || unavailable || description.length === 0} onClick={() => void run(false)}>
              <SparklesIcon aria-hidden /> {result ? "Analyze the new description" : "Analyze job description"}
            </Button>
          ) : (
            <Button variant="outline" disabled={analyze.isPending || unavailable} onClick={() => void run(true)}>
              <RefreshCwIcon aria-hidden /> Refresh recommendations
            </Button>
          )}
          {analyze.isPending && <Busy label="Analyzing… this can take up to a minute." />}
        </div>
        {libraryChanged && !descriptionChanged && !analyze.isPending && (
          <p className="text-sm font-bold">Your library changed since these recommendations were made.</p>
        )}
        {descriptionChanged && !analyze.isPending && (
          <p className="text-sm font-bold">The job description changed since this analysis.</p>
        )}
        {error && (
          <p role="alert" className="flex items-start gap-2 text-sm font-bold">
            <span aria-hidden className="mt-1 inline-block size-2.5 shrink-0 bg-pow-red" />
            {error}
          </p>
        )}
        {usage.data && <UsageMeter quota={usage.data} />}

        {analysis.isPending && resume.analysis_id ? (
          <Busy label="Loading the last analysis…" />
        ) : result ? (
          <AnalysisView result={result} synonyms={synonyms.data?.map((g) => g.terms) ?? []} />
        ) : null}
      </Panel>

      <Panel
        id="ai-critique-heading"
        title="Resume critique"
        aside={critiqueData && <ProviderTag provider={critiqueData.provider} model={critiqueData.model} />}
      >
        <p className="text-sm font-medium text-pow-dark-grey">
          Scores a saved version against this job&apos;s requirements, with specific changes to make.
        </p>
        {!result ? (
          <p className="text-sm font-bold">Analyze the job description first.</p>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Button disabled={critique.isPending || unavailable} onClick={() => void runCritique(null)}>
              <SparklesIcon aria-hidden /> Save version and critique
            </Button>
            {latestVersion !== null && (
              <Button variant="outline" disabled={critique.isPending || unavailable} onClick={() => void runCritique(latestVersion)}>
                Critique version {latestVersion}
              </Button>
            )}
            {critique.isPending && <Busy label="Critiquing… this can take up to a minute." />}
          </div>
        )}
        {critiqueError && (
          <p role="alert" className="flex items-start gap-2 text-sm font-bold">
            <span aria-hidden className="mt-1 inline-block size-2.5 shrink-0 bg-pow-red" />
            {critiqueError}
          </p>
        )}
        {critiqueData && (
          <>
            <p className="text-xs font-semibold text-pow-dark-grey">
              Critiqued {formatDateTime(critiqueData.created_at)}. Changes to the draft since then aren&apos;t reflected.
            </p>
            <CritiqueView result={critiqueData.result} />
          </>
        )}
      </Panel>
    </div>
  )
}
