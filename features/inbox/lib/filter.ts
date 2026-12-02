import type { InboxLevel, InboxSettings, Posting } from "./types"

/**
 * The rule filter (PRD 3.8 step 4): free, in code, before any AI call.
 * Matching is on lower-case words, so "Sr. UX/UI Designer" has the words
 * sr, ux, ui, designer.
 */

const words = (text: string) => text.toLowerCase().replace(/&/g, " and ").match(/[a-z0-9]+/g) ?? []

/** True when the phrase's words appear together, in order, in the text's words. */
export function hasPhrase(text: string, phrase: string): boolean {
  const hay = words(text)
  const needle = words(phrase)
  if (needle.length === 0) return false
  for (let i = 0; i + needle.length <= hay.length; i++) {
    if (needle.every((w, k) => hay[i + k] === w)) return true
  }
  return false
}

export function matchesTitle(title: string, keywords: string[], exclude: string[]): boolean {
  if (exclude.some((w) => hasPhrase(title, w))) return false
  return keywords.length === 0 || keywords.some((k) => hasPhrase(title, k))
}

const ANYWHERE = ["anywhere", "worldwide", "global", "remote"]

/** Names that mean the same place, so "UK" finds "London, United Kingdom" and "US" finds "Remote - USA". */
const SAME_PLACE = [
  ["united states", "united states of america", "us", "usa", "u s", "u s a"],
  ["united kingdom", "uk", "u k", "great britain", "britain", "gb"],
  ["new york", "new york city", "nyc"],
  ["san francisco", "sf", "bay area"],
  ["washington dc", "washington d c", "dc"],
  ["united arab emirates", "uae"],
  ["netherlands", "the netherlands", "holland"],
]

/** The place and the other names it goes by. */
export function placeNames(location: string): string[] {
  const key = words(location).join(" ")
  const group = SAME_PLACE.find((names) => names.includes(key))
  return group ?? [location]
}

/**
 * No locations set: anywhere. Otherwise the posting's location must name one
 * of them, or the job is remote, remote is allowed, and it isn't limited to
 * somewhere else.
 */
export function matchesLocation(posting: Pick<Posting, "location" | "remote">, locations: string[], remoteOk: boolean): boolean {
  const wanted = locations.map((l) => l.trim()).filter(Boolean)
  const place = posting.location ?? ""
  if (posting.remote && !remoteOk && wanted.length === 0) return false
  if (wanted.length === 0) return true
  if (wanted.some((l) => placeNames(l).some((name) => hasPhrase(place, name)))) return true
  if (!posting.remote || !remoteOk) return false
  // "Worldwide" or "Remote" alone; "Remote - US" is limited to the US.
  return words(place).every((w) => ANYWHERE.includes(w))
}

export function isRecent(postedAt: string | null, maxAgeDays: number, now: Date): boolean {
  if (!postedAt) return true
  const age = now.getTime() - Date.parse(postedAt)
  return age <= maxAgeDays * 86_400_000
}

const COMPANY_SUFFIX = new Set(["inc", "llc", "ltd", "limited", "corp", "corporation", "co", "gmbh", "plc", "the"])

export function companyKey(company: string): string {
  return words(company)
    .filter((w) => !COMPANY_SUFFIX.has(w))
    .join(" ")
}

/** Same company and title from two sources: the same job. */
export function dedupeKey(company: string, title: string): string {
  return `${companyKey(company)}|${words(title).join(" ")}`
}

export function isMuted(company: string, muted: string[]): boolean {
  const key = companyKey(company)
  return muted.some((m) => companyKey(m) === key)
}

type Rules = Pick<InboxSettings, "title_keywords" | "exclude_words" | "locations" | "remote_ok" | "max_age_days" | "muted_companies">

export function passesRules(posting: Posting, rules: Rules, now: Date): boolean {
  return (
    matchesTitle(posting.title, rules.title_keywords, rules.exclude_words) &&
    matchesLocation(posting, rules.locations, rules.remote_ok) &&
    isRecent(posting.postedAt, rules.max_age_days, now) &&
    !isMuted(posting.company, rules.muted_companies)
  )
}

/**
 * Postings kept from one refresh: passing the rules, not already in the inbox
 * or on the board (by key), and one per key within the batch.
 */
export function selectNew(postings: Posting[], rules: Rules, known: Set<string>, now: Date): (Posting & { dedupeKey: string })[] {
  const seen = new Set(known)
  const kept: (Posting & { dedupeKey: string })[] = []
  for (const p of postings) {
    if (!passesRules(p, rules, now)) continue
    const key = dedupeKey(p.company, p.title)
    if (seen.has(key)) continue
    seen.add(key)
    kept.push({ ...p, dedupeKey: key })
  }
  return kept
}

/**
 * What the inbox shows: new, scored (or not yet), at a chosen level, above the
 * minimum fit and within the age limit (which may have been lowered since the
 * posting arrived).
 */
export function isShown(
  item: { level: InboxLevel | null; fit: number | null; posted_at: string | null },
  settings: Pick<InboxSettings, "levels" | "min_fit" | "max_age_days">,
  { lower = false, now = new Date() } = {},
): boolean {
  if (!isRecent(item.posted_at, settings.max_age_days, now)) return false
  if (item.level && !settings.levels.includes(item.level)) return false
  if (!lower && item.fit !== null && item.fit < settings.min_fit) return false
  return true
}
