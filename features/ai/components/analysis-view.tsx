"use client"

import { useId, useMemo, useState } from "react"
import Link from "next/link"
import { CheckIcon, MinusIcon, PlusIcon, XIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useBuilder } from "@/features/resumes/components/builder-context"

import { applyRecommendation, isApplied, targetLabel } from "../lib/apply"
import { createMatcher, libraryText, matchKeywords, resumeText, type KeywordMatch, type KeywordStatus } from "../lib/match"
import type { AnalysisResult, Recommendation, Relevance, Requirement } from "../lib/schemas"

const RELEVANCE_LABEL: Record<Relevance, string> = { essential: "Essential", preferred: "Preferred", supporting: "Supporting" }

const STATUS: Record<KeywordStatus, { label: string; icon: typeof CheckIcon; className: string }> = {
  in_resume: { label: "In resume", icon: CheckIcon, className: "bg-pow-black text-pow-white" },
  in_library: { label: "In library, not in resume", icon: PlusIcon, className: "bg-pow-red text-pow-black" },
  not_found: { label: "Not found in your experience", icon: MinusIcon, className: "bg-pow-white text-pow-black" },
}

function Group({ title, children, count }: { title: string; count: number; children: React.ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2 border-t-2 border-pow-black pt-4">
      <h4 id={id} className="flex items-baseline gap-2 text-sm font-extrabold tracking-wide uppercase">
        {title} <span className="text-xs font-bold text-pow-dark-grey">({count})</span>
      </h4>
      {children}
    </section>
  )
}

function RequirementList({ items, essential }: { items: Requirement[]; essential?: boolean }) {
  if (items.length === 0) return <p className="text-sm font-semibold text-pow-muted">None stated in the posting.</p>
  return (
    <ul className="flex flex-col gap-1.5 text-sm">
      {items.map((r) => (
        <li key={r.id} className="flex gap-2">
          <span
            className={`mt-0.5 h-5 min-w-8 shrink-0 border-2 border-pow-black px-1 text-center text-[11px] leading-4 font-bold ${essential ? "bg-pow-red" : "bg-pow-white"}`}
          >
            {r.id}
          </span>
          <span className="font-medium">{r.text}</span>
        </li>
      ))}
    </ul>
  )
}

/** Keywords with live status: they update as the resume changes (PRD 6.4). */
export function KeywordList({ keywords }: { keywords: KeywordMatch[] }) {
  const groups = (["essential", "preferred", "supporting"] as const)
    .map((r) => ({ relevance: r, items: keywords.filter((k) => k.relevance === r) }))
    .filter((g) => g.items.length > 0)
  const found = keywords.filter((k) => k.status === "in_resume").length
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-semibold" aria-live="polite">
        {found} of {keywords.length} keywords are in the resume.
      </p>
      {groups.map((g) => (
        <div key={g.relevance} className="flex flex-col gap-1.5">
          <h5 className="text-xs font-bold tracking-wide text-pow-dark-grey uppercase">{RELEVANCE_LABEL[g.relevance]}</h5>
          <ul className="flex flex-wrap gap-1.5">
            {g.items.map((k) => {
              const s = STATUS[k.status]
              const Icon = s.icon
              return (
                <li
                  key={k.term}
                  className={`inline-flex min-h-7 items-center gap-1.5 border-2 border-pow-black px-2 py-0.5 text-xs font-bold ${s.className}`}
                >
                  <Icon aria-hidden className="size-3.5 shrink-0" />
                  <span>{k.term}</span>
                  <span className="sr-only">: {s.label}</span>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
      {/* A visual key; each chip already names its status for screen readers. */}
      <ul aria-hidden className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-pow-dark-grey">
        {(Object.keys(STATUS) as KeywordStatus[]).map((k) => {
          const Icon = STATUS[k].icon
          return (
            <li key={k} className="flex items-center gap-1">
              <Icon className="size-3.5" />
              {STATUS[k].label}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

const TYPE_TITLE: Record<Recommendation["type"], string> = {
  include_entry: "Include this experience",
  include_item: "Add this point",
  highlight_skill: "Highlight this skill",
  reword: "Reword for clarity",
  work_in_keyword: "Work in a keyword",
  missing_section: "Add a missing section",
}

function RecommendationCard({
  rec,
  requirements,
  onDismiss,
}: {
  rec: Recommendation
  requirements: Map<string, string>
  onDismiss: () => void
}) {
  const { draft, update, library, announce } = useBuilder()
  const applied = isApplied(draft, rec)
  const labels = rec.targets.map((t) => ({ t, label: targetLabel(t, library) })).filter((x) => x.label)
  const rewrite = rec.type === "reword" || rec.type === "work_in_keyword"
  const entryTarget = rec.targets.find((t) => t.kind !== "skill")
  const entryId = entryTarget && "entryId" in entryTarget ? entryTarget.entryId : null
  const title =
    rec.type === "work_in_keyword" && rec.keyword
      ? `Work in “${rec.keyword}”`
      : rec.type === "missing_section"
        ? `Add a ${rec.section} section`
        : TYPE_TITLE[rec.type]

  return (
    <li className="flex flex-col gap-3 border-2 border-pow-black bg-pow-white p-4">
      <div className="flex items-start justify-between gap-3">
        <h5 className="font-extrabold">{title}</h5>
        {applied && (
          <Badge variant="solid">
            <CheckIcon aria-hidden /> In resume
          </Badge>
        )}
      </div>
      {!rewrite && labels.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm font-semibold">
          {labels.map(({ t, label }) => (
            <li key={JSON.stringify(t)} className="border-l-3 border-pow-black pl-2">
              {label}
            </li>
          ))}
        </ul>
      )}
      {rewrite && (
        <div className="grid gap-2 text-sm">
          <div>
            <p className="text-xs font-bold tracking-wide text-pow-dark-grey uppercase">Library wording</p>
            <p className="font-medium">{labels[0]?.label}</p>
          </div>
          <div className="border-l-4 border-pow-red pl-2">
            <p className="text-xs font-bold tracking-wide text-pow-dark-grey uppercase">Suggested for this resume</p>
            <p className="font-semibold">{rec.suggestion}</p>
          </div>
        </div>
      )}
      <p className="text-sm font-medium text-pow-dark-grey">{rec.reason}</p>
      {rec.requirements.length > 0 && (
        <p className="flex flex-wrap gap-1 text-xs font-bold">
          <span className="sr-only">Addresses</span>
          {rec.requirements.map((id) => (
            <span key={id} title={requirements.get(id)} className="border-2 border-pow-black px-1">
              {id}
              <span className="sr-only">: {requirements.get(id)}</span>
            </span>
          ))}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          disabled={applied}
          onClick={() => {
            update((d) => applyRecommendation(d, rec, library, new Date().toISOString()))
            announce(`${title}: added to the resume.`)
          }}
        >
          <CheckIcon aria-hidden /> {rewrite ? "Use this wording" : "Accept"}
          <span className="sr-only">: {title}</span>
        </Button>
        <Button size="sm" variant="ghost" onClick={onDismiss}>
          <XIcon aria-hidden /> Dismiss<span className="sr-only">: {title}</span>
        </Button>
        {entryId && (
          <Link
            href={`/library/${entryId}`}
            className="ml-auto text-xs font-bold underline decoration-2 underline-offset-4 hover:decoration-pow-red"
          >
            View in library
          </Link>
        )}
      </div>
    </li>
  )
}

export function AnalysisView({ result, synonyms }: { result: AnalysisResult; synonyms: string[][] }) {
  const { draft, library } = useBuilder()
  const [dismissed, setDismissed] = useState<Set<string>>(new Set())
  const matcher = useMemo(() => createMatcher(synonyms), [synonyms])
  const libraryWords = useMemo(() => libraryText(library.entries, library.skills), [library])
  const keywords = useMemo(
    () => matchKeywords(result.extraction.keywords, { resume: resumeText(draft), library: libraryWords }, matcher),
    [result.extraction.keywords, draft, libraryWords, matcher],
  )
  const { extraction } = result
  const requirements = new Map([...extraction.essential, ...extraction.preferred, ...extraction.responsibilities].map((r) => [r.id, r.text]))
  const recs = result.recommendations.filter((r) => !dismissed.has(r.id))

  return (
    <div className="flex flex-col gap-4">
      <Group title="Essential requirements" count={extraction.essential.length}>
        <RequirementList items={extraction.essential} essential />
      </Group>
      <Group title="Preferred qualifications" count={extraction.preferred.length}>
        <RequirementList items={extraction.preferred} />
      </Group>
      <Group title="Responsibilities" count={extraction.responsibilities.length}>
        <RequirementList items={extraction.responsibilities} />
      </Group>
      <Group title="Keywords" count={keywords.length}>
        <KeywordList keywords={keywords} />
      </Group>
      <Group title="Recommendations" count={recs.length}>
        <p className="text-xs font-semibold text-pow-dark-grey">
          Every recommendation points at content in your library (Panopticon). Accepting changes this resume only.
          {result.dropped > 0 &&
            ` ${result.dropped === 1 ? "1 suggestion was" : `${result.dropped} suggestions were`} left out because ${result.dropped === 1 ? "it" : "they"} didn't match your library.`}
        </p>
        {result.recommendedBy === null ? (
          <p className="text-sm font-bold">Recommendations didn&apos;t finish. Use Refresh recommendations to try again.</p>
        ) : recs.length === 0 ? (
          <p className="text-sm font-semibold text-pow-muted">
            {result.recommendations.length === 0
              ? "No recommendations: nothing more in your library matches this job."
              : "You've dismissed every recommendation."}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {recs.map((r) => (
              <RecommendationCard
                key={r.id}
                rec={r}
                requirements={requirements}
                onDismiss={() => setDismissed((d) => new Set(d).add(r.id))}
              />
            ))}
          </ul>
        )}
      </Group>
    </div>
  )
}
