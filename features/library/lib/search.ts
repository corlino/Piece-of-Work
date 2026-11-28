import { tabFor, type LibraryTab } from "./categories"
import { readDetails } from "./schema"
import type { LibraryEntry, SkillWithLinks } from "./types"

/** Lower-case and strip accents so "resume" finds "Résumé". */
export function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
}

/**
 * Does an entry match the search? Looks at the title, organization,
 * description, tools, every item's text and the names of linked skills.
 * Every word must appear somewhere.
 */
export function entryMatches(entry: LibraryEntry, query: string, skillNames: Map<string, string>): boolean {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const d = readDetails(entry.details)
  const haystack = normalize(
    [
      entry.title,
      entry.organization,
      entry.location,
      d.description,
      d.field_of_study,
      d.level,
      ...(d.tools ?? []),
      ...entry.library_items.map((i) => i.text),
      ...entry.skill_links.map((l) => skillNames.get(l.skill_id)),
    ]
      .filter(Boolean)
      .join(" \n "),
  )
  return words.every((w) => haystack.includes(w))
}

export function skillMatches(skill: SkillWithLinks, query: string): boolean {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  const haystack = normalize(`${skill.name} ${skill.description ?? ""}`)
  return words.every((w) => haystack.includes(w))
}

/** Newest first: current roles, then by end date, then by start date. */
export function compareEntries(a: LibraryEntry, b: LibraryEntry): number {
  if (a.is_current !== b.is_current) return a.is_current ? -1 : 1
  const aEnd = a.end_date ?? a.start_date ?? ""
  const bEnd = b.end_date ?? b.start_date ?? ""
  if (aEnd !== bEnd) return bEnd.localeCompare(aEnd)
  const aStart = a.start_date ?? ""
  const bStart = b.start_date ?? ""
  if (aStart !== bStart) return bStart.localeCompare(aStart)
  return b.created_at.localeCompare(a.created_at)
}

export type LibraryView = {
  entries: Record<Exclude<LibraryTab, "skills">, LibraryEntry[]>
  skills: SkillWithLinks[]
}

/** Split the library into tabs, applying the search and sort order. */
export function buildLibraryView(entries: LibraryEntry[], skills: SkillWithLinks[], query: string): LibraryView {
  const skillNames = new Map(skills.map((s) => [s.id, s.name]))
  const view: LibraryView = {
    entries: { experience: [], education: [], certifications: [], additional: [] },
    skills: skills.filter((s) => skillMatches(s, query)).sort((a, b) => a.name.localeCompare(b.name)),
  }
  for (const entry of entries) {
    if (entryMatches(entry, query, skillNames)) view.entries[tabFor(entry.category)].push(entry)
  }
  for (const list of Object.values(view.entries)) list.sort(compareEntries)
  return view
}

/** Items in display order. */
export function sortItems<T extends { sort_order: number; created_at: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at))
}
