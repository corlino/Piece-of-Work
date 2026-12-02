"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { BanIcon, ExternalLinkIcon, InboxIcon, PlusIcon, RefreshCwIcon, XIcon } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { AIRequestError } from "@/features/ai/api/ai"
import { announceSwitch, Busy } from "@/features/ai/components/ai-panel"
import { formatDateTime } from "@/features/jobs/lib/dates"

import {
  useAddToInterested,
  useDismissItem,
  useInboxItems,
  useInboxSettings,
  useMuteCompany,
  useRefreshInbox,
  useScoreInbox,
} from "../api/inbox"
import { isShown } from "../lib/filter"
import { LEVEL_LABEL, SOURCE_LABEL, type InboxItem, type InboxSource } from "../lib/types"

export function postedAgo(postedAt: string | null, now = new Date()): string | null {
  if (!postedAt) return null
  const days = Math.floor((now.getTime() - Date.parse(postedAt)) / 86_400_000)
  if (days <= 0) return "Posted today"
  if (days === 1) return "Posted yesterday"
  return `Posted ${days} days ago`
}

/** The Inbox button on Job Watch, with the number of postings waiting, and its sheet (PRD 3.8). */
export function JobInbox() {
  const [open, setOpen] = useState(false)
  const settings = useInboxSettings()
  const items = useInboxItems(Boolean(settings.data?.enabled))
  const count = settings.data?.enabled ? (items.data ?? []).filter((i) => isShown(i, settings.data!)).length : 0

  return (
    <>
      <Button size="lg" variant="outline" onClick={() => setOpen(true)}>
        <InboxIcon aria-hidden /> Inbox
        {count > 0 && (
          <span className="ml-1 min-w-6 border-2 border-pow-black bg-pow-red px-1 text-xs leading-5 font-extrabold">
            {count}
            <span className="sr-only"> new</span>
          </span>
        )}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="right"
          className="w-full overflow-y-auto p-6 data-[side=right]:w-full data-[side=right]:sm:max-w-xl"
        >
          <SheetTitle className="text-2xl font-extrabold">Job inbox</SheetTitle>
          <SheetDescription className="text-sm font-medium text-pow-dark-grey">
            Design jobs from public job feeds, matched to your settings and scored against your library.
          </SheetDescription>
          {open && <InboxPanel />}
        </SheetContent>
      </Sheet>
    </>
  )
}

function InboxPanel() {
  const settings = useInboxSettings()
  const enabled = Boolean(settings.data?.enabled)
  const items = useInboxItems(enabled)
  const refresh = useRefreshInbox()
  const score = useScoreInbox()
  const [scoreError, setScoreError] = useState<string | null>(null)
  const [showLower, setShowLower] = useState(false)
  const scoring = useRef(false)

  // Score postings that arrived since the last look, once per opening (and on, while more remain).
  const unscored = (items.data ?? []).filter((i) => !i.scored_at).length
  useEffect(() => {
    if (!enabled || unscored === 0 || scoring.current || scoreError) return
    scoring.current = true
    score
      .mutateAsync()
      .then((res) => announceSwitch(res.notices))
      .catch((e) => setScoreError(e instanceof AIRequestError ? e.message : "Couldn't score the new postings."))
      .finally(() => {
        scoring.current = false
      })
  }, [enabled, unscored, scoreError, score])

  if (settings.isPending) return <Skeleton className="mt-6 h-40" />
  if (!settings.data?.enabled)
    return (
      <div className="mt-6 flex flex-col items-start gap-3 border-2 border-pow-black bg-pow-off-white p-4">
        <p className="font-bold">The inbox is off.</p>
        <p className="text-sm font-medium">
          Choose the job titles, places and companies to watch in Settings, then turn it on. New postings arrive once a
          day.
        </p>
        <Button asChild variant="outline">
          <Link href="/settings#job-inbox">Set up the inbox</Link>
        </Button>
      </div>
    )

  const s = settings.data
  const all = items.data ?? []
  const shown = all.filter((i) => isShown(i, s))
  const lower = all.filter((i) => !isShown(i, s) && isShown(i, s, { lower: true }))

  async function runRefresh() {
    try {
      const res = await refresh.mutateAsync()
      setScoreError(null)
      toast.success(res.added === 0 ? "No new postings." : `${res.added} new posting${res.added === 1 ? "" : "s"}.`)
    } catch (e) {
      toast.error(e instanceof AIRequestError ? e.message : "Couldn't refresh the inbox. Try again.")
    }
  }

  return (
    <div className="mt-4 flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" disabled={refresh.isPending} onClick={() => void runRefresh()}>
          <RefreshCwIcon aria-hidden /> Refresh now
        </Button>
        <p className="text-xs font-semibold text-pow-dark-grey">
          {s.refreshed_at ? `Last refreshed ${formatDateTime(s.refreshed_at)}.` : "Not refreshed yet."}{" "}
          <Link href="/settings#job-inbox" className="font-bold text-pow-black underline">
            Inbox settings
          </Link>
        </p>
      </div>
      {refresh.isPending && <Busy label="Checking job feeds…" />}
      {score.isPending && <Busy label="Scoring new postings against your library…" />}
      {scoreError && (
        <p role="alert" className="flex items-start gap-2 text-sm font-bold">
          <span aria-hidden className="mt-1 inline-block size-2.5 shrink-0 bg-pow-red" />
          {scoreError} They&apos;re shown unscored.
        </p>
      )}
      {s.last_errors.length > 0 && (
        <div className="border-2 border-pow-black bg-pow-off-white p-3 text-sm">
          <p className="font-extrabold">Last refresh:</p>
          <ul className="list-disc pl-5 font-medium">
            {s.last_errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      {items.isPending ? (
        <Skeleton className="h-40" />
      ) : items.isError ? (
        <p role="alert" className="font-bold">
          Couldn&apos;t load the inbox. Check your connection.
        </p>
      ) : shown.length === 0 && lower.length === 0 ? (
        <p className="border-2 border-dashed border-pow-black p-4 text-sm font-semibold">
          Nothing waiting. New postings that match your settings will show up here.
        </p>
      ) : (
        <>
          {shown.length === 0 && <p className="text-sm font-semibold">No strong matches right now.</p>}
          <ul className="flex flex-col gap-3">
            {shown.map((item) => (
              <li key={item.id}>
                <InboxCard item={item} />
              </li>
            ))}
          </ul>
          {lower.length > 0 && (
            <div className="flex flex-col gap-3">
              <Button variant="outline" size="sm" className="self-start" aria-expanded={showLower} onClick={() => setShowLower((v) => !v)}>
                {showLower ? "Hide lower matches" : `Show ${lower.length} lower match${lower.length === 1 ? "" : "es"}`}
              </Button>
              {showLower && (
                <ul className="flex flex-col gap-3">
                  {lower.map((item) => (
                    <li key={item.id}>
                      <InboxCard item={item} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function InboxCard({ item }: { item: InboxItem }) {
  const add = useAddToInterested()
  const dismiss = useDismissItem()
  const mute = useMuteCompany()
  const busy = add.isPending || dismiss.isPending || mute.isPending
  const where = [item.location, item.remote && !/remote/i.test(item.location ?? "") ? "Remote" : null].filter(Boolean).join(" · ")
  const facts = [postedAgo(item.posted_at), item.level ? LEVEL_LABEL[item.level] : null, item.salary].filter(Boolean)
  const source = SOURCE_LABEL[item.source as InboxSource] ?? item.source
  const headingId = `inbox-${item.id}`

  return (
    <article aria-labelledby={headingId} className="flex flex-col gap-2 border-2 border-pow-black bg-pow-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 id={headingId} className="text-base leading-snug font-extrabold">
            {item.title}
          </h3>
          <p className="text-sm font-bold">{item.company}</p>
          {where && <p className="text-sm font-medium text-pow-dark-grey">{where}</p>}
        </div>
        {item.fit !== null ? (
          <p className="shrink-0 border-2 border-pow-black px-2 py-1 text-center">
            <span className="block font-display text-2xl leading-none">{item.fit}</span>
            <span className="block text-[10px] font-extrabold tracking-wide uppercase">fit</span>
          </p>
        ) : (
          <p className="shrink-0 text-xs font-semibold text-pow-dark-grey">{item.scored_at ? "No score" : "Not scored yet"}</p>
        )}
      </div>
      {facts.length > 0 && <p className="text-xs font-semibold text-pow-dark-grey">{facts.join(" · ")}</p>}
      {item.reason && <p className="border-l-3 border-pow-black pl-2 text-sm font-medium">{item.reason}</p>}
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          disabled={busy}
          onClick={() =>
            add.mutateAsync(item).then(
              () => toast.success(`${item.title} added to Interested.`),
              () => toast.error("Couldn't add the job. Try again."),
            )
          }
        >
          <PlusIcon aria-hidden /> Add to Interested
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => dismiss.mutateAsync(item.id).catch(() => toast.error("Couldn't dismiss it. Try again."))}
        >
          <XIcon aria-hidden /> Dismiss<span className="sr-only"> {item.title}</span>
        </Button>
        <Button asChild size="sm" variant="outline">
          <a href={item.url} target="_blank" rel="noopener noreferrer">
            <ExternalLinkIcon aria-hidden /> Open posting<span className="sr-only"> (opens in a new tab)</span>
          </a>
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={busy}
          onClick={() =>
            mute.mutateAsync(item.company).then(
              () => toast.success(`${item.company} muted.`),
              () => toast.error("Couldn't mute the company. Try again."),
            )
          }
        >
          <BanIcon aria-hidden /> Mute {item.company}
        </Button>
      </div>
      <p className="text-xs font-semibold text-pow-dark-grey">via {source}</p>
    </article>
  )
}
