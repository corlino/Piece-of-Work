"use client"

import type { ReactNode } from "react"

import { CATEGORY_LABEL, OVERALL_METHOD } from "../lib/score"
import type { CritiqueResult } from "../lib/schemas"

function Bar({ value, label }: { value: number; label: string }) {
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      className="h-3 border-2 border-pow-black bg-pow-white"
    >
      <div className="h-full bg-pow-red" style={{ width: `${value}%` }} />
    </div>
  )
}

/** What a resume or letter critique has in common, for ScoreReport. */
export type ScoreReportData = {
  versionNo: number
  assessment: string
  overall: number
  scores: {
    category: string
    score: number | null
    criteria: { key: string; label: string; rating: number; evidence: string }[]
    method: string
  }[]
  requirements: { id: string; text: string; shown: boolean }[]
  strengths: string[]
  recommendations: { text: string; evidence: string[] }[]
}

/** Critique and scores (PRD 7, style guide 9.4). Advisory, with the method shown (AI-10). */
export function CritiqueView({ result }: { result: CritiqueResult }) {
  return <ScoreReport result={result} labels={CATEGORY_LABEL} overallMethod={OVERALL_METHOD} subject="resume" />
}

/**
 * The shared critique layout; `subject` words the copy, `children` adds checks after the assessment and
 * `recommendationAction` adds controls under a recommendation (by index).
 */
export function ScoreReport({
  result,
  labels,
  overallMethod,
  subject,
  children,
  recommendationAction,
}: {
  result: ScoreReportData
  labels: Record<string, string>
  overallMethod: string
  subject: "resume" | "letter"
  children?: ReactNode
  recommendationAction?: (index: number) => ReactNode
}) {
  const missing = result.requirements.filter((r) => !r.shown)
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 border-2 border-pow-black bg-pow-white p-4 sm:flex-row sm:items-center sm:gap-5">
        <p className="flex items-baseline gap-1">
          <span className="font-display text-6xl leading-none">{result.overall}</span>
          <span className="text-sm font-bold">/ 100</span>
          <span className="sr-only">overall score</span>
        </p>
        <div className="flex flex-col gap-1">
          <p className="text-sm font-extrabold tracking-wide uppercase">Overall · version {result.versionNo}</p>
          <p className="text-xs font-semibold text-pow-dark-grey">
            Advisory feedback on how well this {subject} shows your fit. It doesn&apos;t predict interviews or hiring decisions.
          </p>
        </div>
      </div>

      <p className="text-sm font-medium">{result.assessment}</p>

      {children}

      <section className="flex flex-col gap-3">
        <h4 className="text-sm font-extrabold tracking-wide uppercase">Scores by category</h4>
        <ul className="flex flex-col gap-3">
          {result.scores.map((s) => (
            <li key={s.category} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3 text-sm font-bold">
                <span>{labels[s.category]}</span>
                <span>{s.score === null ? "Not scored" : `${s.score} / 100`}</span>
              </div>
              {s.score !== null && <Bar value={s.score} label={labels[s.category]} />}
              <details className="group text-sm">
                <summary className="cursor-pointer text-xs font-bold underline decoration-2 underline-offset-4 hover:decoration-pow-red">
                  How this is scored<span className="sr-only">: {labels[s.category]}</span>
                </summary>
                <div className="mt-2 flex flex-col gap-2 border-l-3 border-pow-black pl-3">
                  <p className="text-xs font-semibold text-pow-dark-grey">{s.method}</p>
                  {s.criteria.length > 0 && (
                    <ul className="flex flex-col gap-2">
                      {s.criteria.map((c) => (
                        <li key={c.key}>
                          <p className="font-bold">
                            {c.label}: {c.rating} of 4
                          </p>
                          <p className="text-xs font-medium text-pow-dark-grey">{c.evidence}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </details>
            </li>
          ))}
        </ul>
        <p className="text-xs font-semibold text-pow-dark-grey">{overallMethod}</p>
      </section>

      {result.strengths.length > 0 && (
        <section className="flex flex-col gap-2">
          <h4 className="text-sm font-extrabold tracking-wide uppercase">Strengths</h4>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm font-medium">
            {result.strengths.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-2">
        <h4 className="text-sm font-extrabold tracking-wide uppercase">Essential requirements not shown in your {subject}</h4>
        {missing.length === 0 ? (
          <p className="text-sm font-semibold text-pow-dark-grey">{subject === "resume" ? "Every essential requirement is shown by at least one line." : "Every essential requirement is mentioned in at least one paragraph."}</p>
        ) : (
          <ul className="flex flex-col gap-1.5 text-sm">
            {missing.map((r) => (
              <li key={r.id} className="flex gap-2">
                <span className="mt-0.5 h-5 min-w-8 shrink-0 border-2 border-pow-black bg-pow-red px-1 text-center text-[11px] leading-4 font-bold">
                  {r.id}
                </span>
                <span className="font-medium">{r.text}</span>
              </li>
            ))}
          </ul>
        )}
        {missing.length > 0 && (
          <p className="text-xs font-semibold text-pow-dark-grey">
            {subject === "resume"
              ? "“Not shown” means this resume doesn't mention it, not that you lack it. Add it if your experience covers it."
              : "A letter needn't cover every requirement. “Not shown” means this letter doesn't mention it, not that you lack it."}
          </p>
        )}
      </section>

      {result.recommendations.length > 0 && (
        <section className="flex flex-col gap-2">
          <h4 className="text-sm font-extrabold tracking-wide uppercase">What to change</h4>
          <ol className="flex flex-col gap-3">
            {result.recommendations.map((r, i) => (
              <li key={i} className="border-2 border-pow-black bg-pow-white p-3 text-sm">
                <p className="font-semibold">{r.text}</p>
                {r.evidence.length > 0 && (
                  <ul className="mt-2 flex flex-col gap-1">
                    {r.evidence.map((e) => (
                      <li key={e} className="border-l-3 border-pow-black pl-2 text-xs font-medium text-pow-dark-grey">
                        {e}
                      </li>
                    ))}
                  </ul>
                )}
                {recommendationAction?.(i)}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  )
}
