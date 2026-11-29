import { readDetails } from "@/features/library/lib/schema"
import type { LibraryEntry, Skill } from "@/features/library/lib/types"
import { printableSections } from "@/features/resumes/lib/build"
import type { ResumeSnapshot } from "@/features/resumes/lib/snapshot"

import type { Keyword } from "./schemas"

/**
 * Keyword matching in code, no AI (TAD 6.1 step 2). Terms are compared as
 * whole words after normalising case, punctuation and simple plurals, and a
 * synonym group (UX = user experience) counts as one term.
 */

export type KeywordStatus = "in_resume" | "in_library" | "not_found"

/** Seeded once into Settings › Keyword synonyms, where they can be edited. */
export const DEFAULT_SYNONYMS: string[][] = [
  ["UX", "user experience"],
  ["UI", "user interface"],
  ["JavaScript", "JS"],
  ["TypeScript", "TS"],
  ["CI/CD", "continuous integration", "continuous delivery"],
  ["A/B testing", "split testing", "experimentation"],
  ["SEO", "search engine optimization"],
  ["KPI", "key performance indicator"],
  ["PM", "project management", "project manager"],
  ["stakeholder management", "stakeholder engagement"],
  ["cross-functional", "cross functional", "multidisciplinary"],
  ["machine learning", "ML"],
  ["artificial intelligence", "AI"],
  ["customer service", "customer support"],
  ["Postgres", "PostgreSQL"],
]

const WORD = /[a-z0-9]+(?:[+#]+|(?:[./][a-z0-9]+)*)/g

function singular(word: string): string {
  if (word.length <= 3 || /[^a-z]/.test(word)) return word
  if (word.endsWith("ies") && word.length > 4) return `${word.slice(0, -3)}y`
  if (word.endsWith("sses") || word.endsWith("xes") || word.endsWith("ches") || word.endsWith("shes")) return word.slice(0, -2)
  if (word.endsWith("s") && !word.endsWith("ss") && !word.endsWith("us") && !word.endsWith("is")) return word.slice(0, -1)
  return word
}

/** Lower-case words with plurals folded: "User Journeys" → ["user", "journey"]. */
export function tokens(text: string): string[] {
  return (text.toLowerCase().replace(/[‘’']/g, "").match(WORD) ?? []).map(singular)
}

export function normalizeTerm(term: string): string {
  return tokens(term).join(" ")
}

function containsSequence(haystack: string[], needle: string[]): boolean {
  if (needle.length === 0 || needle.length > haystack.length) return false
  outer: for (let i = 0; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) if (haystack[i + j] !== needle[j]) continue outer
    return true
  }
  return false
}

export type Matcher = {
  /** Every spelling that counts as this term, normalised. */
  variants: (term: string) => string[][]
  matches: (term: string, text: string[]) => boolean
}

export function createMatcher(synonymGroups: string[][]): Matcher {
  const groupOf = new Map<string, string[][]>()
  for (const group of synonymGroups) {
    const normalized = group.map(tokens).filter((t) => t.length > 0)
    for (const t of normalized) {
      const key = t.join(" ")
      const existing = groupOf.get(key) ?? []
      groupOf.set(key, [...existing, ...normalized])
    }
  }
  const variants = (term: string) => {
    const t = tokens(term)
    const group = groupOf.get(t.join(" "))
    return group ? [t, ...group] : [t]
  }
  return { variants, matches: (term, text) => variants(term).some((v) => containsSequence(text, v)) }
}

/** All the words a resume prints (header contact details excluded). */
export function resumeText(snapshot: ResumeSnapshot): string[] {
  const parts: string[] = [snapshot.header.headline]
  for (const s of printableSections(snapshot)) {
    parts.push(s.title)
    for (const b of s.blocks) parts.push(b.text)
    for (const e of s.entries) {
      parts.push(e.title, e.organization, e.detail, e.description, e.tools)
      for (const b of e.blocks) parts.push(b.text)
    }
  }
  return tokens(parts.join(" \n "))
}

/** All the words in the Master Library. */
export function libraryText(entries: LibraryEntry[], skills: Pick<Skill, "name">[]): string[] {
  const parts: string[] = skills.map((s) => s.name)
  for (const e of entries) {
    const d = readDetails(e.details)
    parts.push(e.title, e.organization ?? "", d.description ?? "", d.field_of_study ?? "", (d.tools ?? []).join(", "))
    for (const i of e.library_items) parts.push(i.text)
  }
  return tokens(parts.join(" \n "))
}

export type KeywordMatch = Keyword & { status: KeywordStatus }

export function matchKeywords(
  keywords: Keyword[],
  { resume, library }: { resume: string[]; library: string[] },
  matcher: Matcher,
): KeywordMatch[] {
  return keywords.map((k) => ({
    ...k,
    status: matcher.matches(k.term, resume) ? "in_resume" : matcher.matches(k.term, library) ? "in_library" : "not_found",
  }))
}

/** Remove repeats and synonyms of earlier terms, keeping the highest relevance. */
export function dedupeKeywords(keywords: Keyword[], matcher: Matcher): Keyword[] {
  const rank = { essential: 0, preferred: 1, supporting: 2 } as const
  const sorted = [...keywords].sort((a, b) => rank[a.relevance] - rank[b.relevance])
  const kept: Keyword[] = []
  const seen = new Set<string>()
  for (const k of sorted) {
    const term = k.term.trim()
    const forms = matcher.variants(term).map((v) => v.join(" "))
    if (!forms[0] || forms.some((f) => seen.has(f))) continue
    forms.forEach((f) => seen.add(f))
    kept.push({ term, relevance: k.relevance })
  }
  return kept
}
