import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"

import { usingFakeAI } from "@/features/ai/server/call-ai"
import type { Database } from "@/lib/supabase/database.types"

import { dedupeKey, selectNew } from "../lib/filter"
import { adzunaUrl, boardUrl, fromAdzuna, fromRemotive, PARSE_BOARD, REMOTIVE_URL } from "../lib/sources"
import { SOURCE_LABEL, type InboxCompany, type InboxSettings, type Posting } from "../lib/types"

type Supabase = SupabaseClient<Database>

/** Remotive asks for at most 4 requests a day (PRD 3.8). */
const REMOTIVE_GAP_MS = 6 * 3_600_000
const FETCH_TIMEOUT_MS = 10_000
const PARALLEL = 5
/** Dismissed postings are kept this long, so they don't come back. */
const KEEP_DISMISSED_DAYS = 60
/** Adzuna is searched once per title keyword, up to this many. */
const ADZUNA_SEARCHES = 6

export type Fetcher = (url: string) => Promise<unknown>

const fetchJson: Fetcher = async (url) => {
  const res = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "PieceOfWork/1.0 (personal job inbox)" },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    cache: "no-store",
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

type Task = { label: string; run: () => Promise<Posting[]> }

async function runAll(tasks: Task[]): Promise<{ postings: Posting[]; errors: string[] }> {
  const postings: Posting[] = []
  const errors: string[] = []
  let next = 0
  async function worker() {
    while (next < tasks.length) {
      const task = tasks[next++]
      try {
        postings.push(...(await task.run()))
      } catch (error) {
        console.error(`[inbox] ${task.label} failed`, error instanceof Error ? error.message : error)
        errors.push(`${task.label} couldn't be reached.`)
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(PARALLEL, tasks.length) }, worker))
  return { postings, errors }
}

function adzunaKeys() {
  const appId = process.env.ADZUNA_APP_ID?.trim()
  const appKey = process.env.ADZUNA_APP_KEY?.trim()
  return appId && appKey ? { appId, appKey } : null
}

/** Postings for end-to-end tests (AI_PROVIDER=fake): no network. */
export function fakePostings(now: Date): Posting[] {
  const at = new Date(now.getTime() - 3_600_000).toISOString()
  const base = { source: "greenhouse" as const, location: "London, UK", remote: false, postedAt: at, salary: null }
  return [
    { ...base, externalId: "e2e-1", url: "https://example.com/jobs/e2e-1", title: "E2E Associate Product Designer", company: "E2E Inbox Co", description: "Design flows with the team. Figma, user research." },
    { ...base, externalId: "e2e-2", url: "https://example.com/jobs/e2e-2", title: "E2E Senior Product Designer", company: "E2E Inbox Co", description: "Lead design." },
    { ...base, externalId: "e2e-3", url: "https://example.com/jobs/e2e-3", title: "E2E Junior UX Designer", company: "E2E Remote Co", location: "Worldwide", remote: true, description: "Remote junior role." },
  ]
}

export function buildTasks(
  settings: InboxSettings,
  companies: Pick<InboxCompany, "board" | "slug" | "name">[],
  now: Date,
  fetcher: Fetcher = fetchJson,
): { tasks: Task[]; remotive: boolean; notes: string[] } {
  const tasks: Task[] = []
  const notes: string[] = []
  if (settings.use_boards) {
    for (const c of companies) {
      tasks.push({
        label: `${c.name} (${SOURCE_LABEL[c.board]})`,
        run: async () => PARSE_BOARD[c.board](await fetcher(boardUrl(c.board, c.slug)), c.name),
      })
    }
  }
  const remotiveDue = !settings.remotive_fetched_at || now.getTime() - Date.parse(settings.remotive_fetched_at) >= REMOTIVE_GAP_MS
  const remotive = settings.use_remotive && remotiveDue
  if (remotive) tasks.push({ label: "Remotive", run: async () => fromRemotive(await fetcher(REMOTIVE_URL)) })
  if (settings.use_adzuna) {
    const keys = adzunaKeys()
    if (!keys) notes.push("Adzuna isn't set up on the server (ADZUNA_APP_ID and ADZUNA_APP_KEY).")
    else if (!settings.adzuna_country) notes.push("Choose a country for Adzuna in Settings.")
    else {
      const searches = settings.title_keywords.slice(0, ADZUNA_SEARCHES)
      for (const what of searches.length ? searches : ["designer"]) {
        const url = adzunaUrl({ ...keys, country: settings.adzuna_country, what, where: settings.adzuna_where, maxDaysOld: settings.max_age_days })
        tasks.push({ label: `Adzuna (“${what}”)`, run: async () => fromAdzuna(await fetcher(url)) })
      }
    }
  }
  return { tasks, remotive, notes }
}

export type RefreshResult = { added: number; errors: string[]; skipped?: "disabled" }

/**
 * Fetch, filter and store new postings for one person (PRD 3.8 steps 2–4, 6).
 * Works with their own client ("Refresh now") or the secret-key client (the
 * daily cron), so every query names user_id itself.
 */
export async function refreshInbox(supabase: Supabase, userId: string, { now = new Date(), fetcher }: { now?: Date; fetcher?: Fetcher } = {}): Promise<RefreshResult> {
  const { data: settings, error } = await supabase.from("inbox_settings").select("*").eq("user_id", userId).maybeSingle()
  if (error) throw new Error(error.message)
  if (!settings?.enabled) return { added: 0, errors: [], skipped: "disabled" }

  const [{ data: companies }, { data: items }, { data: jobs }] = await Promise.all([
    supabase.from("inbox_companies").select("board, slug, name").eq("user_id", userId),
    supabase.from("inbox_items").select("dedupe_key").eq("user_id", userId),
    supabase.from("jobs").select("title, company").eq("user_id", userId),
  ])
  const known = new Set([...(items ?? []).map((i) => i.dedupe_key), ...(jobs ?? []).map((j) => dedupeKey(j.company, j.title))])

  let postings: Posting[]
  let errors: string[]
  let remotive = false
  if (usingFakeAI() && !fetcher) {
    postings = fakePostings(now)
    errors = []
  } else {
    const plan = buildTasks(settings, companies ?? [], now, fetcher)
    remotive = plan.remotive
    const fetched = await runAll(plan.tasks)
    postings = fetched.postings
    errors = [...plan.notes, ...fetched.errors]
  }

  const fresh = selectNew(postings, settings, known, now)
  let added = 0
  if (fresh.length) {
    const rows = fresh.map((p) => ({
      user_id: userId,
      source: p.source,
      external_id: p.externalId.slice(0, 200),
      url: p.url,
      title: p.title.slice(0, 300),
      company: p.company.slice(0, 200),
      location: p.location?.slice(0, 200) ?? null,
      remote: p.remote,
      posted_at: p.postedAt,
      description: p.description,
      salary: p.salary?.slice(0, 200) ?? null,
      dedupe_key: p.dedupeKey,
    }))
    const { data: inserted, error: insertError } = await supabase
      .from("inbox_items")
      .upsert(rows, { onConflict: "user_id,source,external_id", ignoreDuplicates: true })
      .select("id")
    if (insertError) throw new Error(insertError.message)
    added = inserted?.length ?? 0
  }

  await Promise.all([
    supabase
      .from("inbox_settings")
      .update({ refreshed_at: now.toISOString(), last_errors: errors.slice(0, 20), ...(remotive ? { remotive_fetched_at: now.toISOString() } : {}) })
      .eq("user_id", userId),
    supabase
      .from("inbox_items")
      .delete()
      .eq("user_id", userId)
      .eq("status", "dismissed")
      .lt("updated_at", new Date(now.getTime() - KEEP_DISMISSED_DAYS * 86_400_000).toISOString()),
  ])
  return { added, errors }
}
