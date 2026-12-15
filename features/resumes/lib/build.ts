import { CATEGORY } from "@/features/library/lib/categories"
import { formatMonth, formatRange } from "@/features/library/lib/dates"
import { readDetails } from "@/features/library/lib/schema"
import { sortItems } from "@/features/library/lib/search"
import type { LibraryCategory, LibraryEntry, LibraryItem, Skill } from "@/features/library/lib/types"

import {
  SECTION_LABEL,
  emptySnapshot,
  isListSection,
  type ResumeBlock,
  type ResumeEntry,
  type ResumeHeader,
  type ResumeSection,
  type ResumeSnapshot,
  type SectionType,
} from "./snapshot"

/**
 * Pure helpers that build and change a resume snapshot (TAD 4.3). Every
 * function returns new objects; nothing is mutated, so React state and
 * TanStack Query caches stay safe.
 */

export function newId(): string {
  return crypto.randomUUID()
}

const SECTION_FOR_CATEGORY: Record<LibraryCategory, SectionType> = {
  summary: "summary",
  experience: "experience",
  education: "education",
  certification: "certifications",
  project: "projects",
  volunteer: "volunteer",
  publication: "publications",
  award: "awards",
  language: "languages",
  other: "additional",
}

export function sectionForCategory(category: LibraryCategory): SectionType {
  return SECTION_FOR_CATEGORY[category]
}

/** Library categories whose entries can go in a section of this type. */
export function categoriesForSection(type: SectionType): LibraryCategory[] {
  return (Object.keys(SECTION_FOR_CATEGORY) as LibraryCategory[]).filter((c) => SECTION_FOR_CATEGORY[c] === type)
}

/** Default sections for a new resume, in a conventional order. */
export const DEFAULT_SECTIONS: SectionType[] = ["summary", "experience", "education", "skills"]

export function createSection(type: SectionType, title = SECTION_LABEL[type]): ResumeSection {
  return { id: newId(), type, title, entries: [], blocks: [] }
}

type Profile = {
  full_name: string | null
  email: string | null
  phone: string | null
  location: string | null
  links: unknown
}

export function readLinks(value: unknown): { label: string; url: string }[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((l): l is { label?: unknown; url?: unknown } => Boolean(l) && typeof l === "object")
    .map((l) => ({ label: typeof l.label === "string" ? l.label : "", url: typeof l.url === "string" ? l.url : "" }))
    .filter((l) => l.url)
    .slice(0, 6)
}

/** The resume header copies the profile; later profile edits don't flow in. */
export function headerFromProfile(profile: Profile | null | undefined, headline = ""): ResumeHeader {
  return {
    name: profile?.full_name ?? "",
    headline,
    email: profile?.email ?? "",
    phone: profile?.phone ?? "",
    location: profile?.location ?? "",
    links: readLinks(profile?.links),
  }
}

export function initialSnapshot(profile: Profile | null | undefined): ResumeSnapshot {
  return { ...emptySnapshot(), header: headerFromProfile(profile), sections: DEFAULT_SECTIONS.map((t) => createSection(t)) }
}

// ---------------------------------------------------------------------------
// Copying library content
// ---------------------------------------------------------------------------

/** An entry's items in the order the resume uses: by kind, then library order. */
export function libraryItemsInOrder(entry: LibraryEntry): LibraryItem[] {
  const kinds = CATEGORY[entry.category].itemKinds
  return kinds.flatMap((kind) => sortItems(entry.library_items.filter((i) => i.kind === kind)))
}

function entryDates(entry: LibraryEntry): string {
  const mode = CATEGORY[entry.category].dates
  if (mode === "none") return ""
  if (mode === "single") return formatMonth(entry.start_date)
  if (entry.category === "certification") {
    const issued = formatMonth(entry.start_date)
    const expires = formatMonth(entry.end_date)
    if (issued && expires) return `${issued} · Expires ${expires}`
    return issued || (expires ? `Expires ${expires}` : "")
  }
  return formatRange(entry)
}

/** The entry-level fields a resume copies from a library entry. */
export function entryFields(entry: LibraryEntry) {
  const d = readDetails(entry.details)
  return {
    title: entry.title,
    organization: entry.organization ?? "",
    location: entry.location ?? "",
    dates: entryDates(entry),
    detail: (entry.category === "education" ? d.field_of_study : entry.category === "language" ? d.level : "") ?? "",
    description: entry.category === "summary" ? "" : (d.description ?? ""),
    tools: d.tools?.length ? d.tools.join(", ") : "",
    link: d.credential_url || d.url || "",
  }
}

/** A library point's link, in the block's shape (both blank when it has none). */
export const itemLink = (item: Pick<LibraryItem, "link" | "link_label">) => ({ link: item.link ?? "", linkLabel: item.link_label ?? "" })

export function blockFromItem(item: LibraryItem): ResumeBlock {
  return { id: newId(), source: { itemId: item.id }, text: item.text, ...itemLink(item), edited: false }
}

export function blockFromSkill(skill: Skill): ResumeBlock {
  return { id: newId(), source: { skillId: skill.id }, text: skill.name, edited: false }
}

export function blockFromSummary(entry: LibraryEntry): ResumeBlock {
  return { id: newId(), source: { entryId: entry.id }, text: readDetails(entry.details).description ?? "", edited: false }
}

export function customBlock(text = ""): ResumeBlock {
  return { id: newId(), source: null, text, edited: true }
}

/** A library entry copied into a resume, with all its items selected. */
export function entryFromLibrary(entry: LibraryEntry, now: string): ResumeEntry {
  return {
    id: newId(),
    source: { entryId: entry.id, syncedAt: now },
    ...entryFields(entry),
    edited: false,
    blocks: libraryItemsInOrder(entry).map(blockFromItem),
  }
}

export function customEntry(): ResumeEntry {
  return {
    id: newId(),
    source: null,
    title: "",
    organization: "",
    location: "",
    dates: "",
    detail: "",
    description: "",
    tools: "",
    link: "",
    edited: true,
    blocks: [],
  }
}

// ---------------------------------------------------------------------------
// Updating a snapshot immutably
// ---------------------------------------------------------------------------

export function mapSection(
  snapshot: ResumeSnapshot,
  sectionId: string,
  fn: (section: ResumeSection) => ResumeSection,
): ResumeSnapshot {
  return { ...snapshot, sections: snapshot.sections.map((s) => (s.id === sectionId ? fn(s) : s)) }
}

export function mapEntry(
  snapshot: ResumeSnapshot,
  sectionId: string,
  entryId: string,
  fn: (entry: ResumeEntry) => ResumeEntry,
): ResumeSnapshot {
  return mapSection(snapshot, sectionId, (s) => ({ ...s, entries: s.entries.map((e) => (e.id === entryId ? fn(e) : e)) }))
}

/** Move the element with this id one place up (-1) or down (1). Unchanged at the ends. */
export function moveById<T extends { id: string }>(list: T[], id: string, direction: -1 | 1): T[] {
  const from = list.findIndex((x) => x.id === id)
  const to = from + direction
  if (from < 0 || to < 0 || to >= list.length) return list
  const next = [...list]
  ;[next[from], next[to]] = [next[to], next[from]]
  return next
}

export function removeById<T extends { id: string }>(list: T[], id: string): T[] {
  return list.filter((x) => x.id !== id)
}

export function replaceById<T extends { id: string }>(list: T[], id: string, fn: (x: T) => T): T[] {
  return list.map((x) => (x.id === id ? fn(x) : x))
}

// ---------------------------------------------------------------------------
// Selecting library content (the library drawer's checkboxes)
// ---------------------------------------------------------------------------

export function findEntryBySource(section: ResumeSection, libraryEntryId: string): ResumeEntry | undefined {
  return section.entries.find((e) => e.source?.entryId === libraryEntryId)
}

export function hasItem(entry: ResumeEntry, itemId: string): boolean {
  return entry.blocks.some((b) => b.source && "itemId" in b.source && b.source.itemId === itemId)
}

export function hasSkill(section: ResumeSection, skillId: string): boolean {
  return section.blocks.some((b) => b.source && "skillId" in b.source && b.source.skillId === skillId)
}

export function hasSummary(section: ResumeSection, entryId: string): boolean {
  return section.blocks.some((b) => b.source && "entryId" in b.source && b.source.entryId === entryId)
}

/** Add a library entry to an entry section (all items selected), or remove it. */
export function toggleLibraryEntry(section: ResumeSection, entry: LibraryEntry, now: string): ResumeSection {
  const existing = findEntryBySource(section, entry.id)
  if (existing) return { ...section, entries: removeById(section.entries, existing.id) }
  return { ...section, entries: [...section.entries, entryFromLibrary(entry, now)] }
}

/**
 * Select or deselect one item of an entry already in the resume. A newly
 * selected item goes where it sits in the library, relative to the other
 * library items; custom blocks keep their places.
 */
export function toggleItem(resumeEntry: ResumeEntry, libraryEntry: LibraryEntry, item: LibraryItem): ResumeEntry {
  if (hasItem(resumeEntry, item.id)) {
    return {
      ...resumeEntry,
      blocks: resumeEntry.blocks.filter((b) => !(b.source && "itemId" in b.source && b.source.itemId === item.id)),
    }
  }
  const order = libraryItemsInOrder(libraryEntry).map((i) => i.id)
  const rank = order.indexOf(item.id)
  // Insert after the last block whose library item comes before this one.
  let at = 0
  resumeEntry.blocks.forEach((b, index) => {
    if (b.source && "itemId" in b.source && order.indexOf(b.source.itemId) < rank) at = index + 1
  })
  const blocks = [...resumeEntry.blocks]
  blocks.splice(at, 0, blockFromItem(item))
  return { ...resumeEntry, blocks }
}

export function toggleSkill(section: ResumeSection, skill: Skill): ResumeSection {
  if (hasSkill(section, skill.id)) {
    return { ...section, blocks: section.blocks.filter((b) => !(b.source && "skillId" in b.source && b.source.skillId === skill.id)) }
  }
  return { ...section, blocks: [...section.blocks, blockFromSkill(skill)] }
}

export function toggleSummary(section: ResumeSection, entry: LibraryEntry): ResumeSection {
  if (hasSummary(section, entry.id)) {
    return { ...section, blocks: section.blocks.filter((b) => !(b.source && "entryId" in b.source && b.source.entryId === entry.id)) }
  }
  return { ...section, blocks: [...section.blocks, blockFromSummary(entry)] }
}

// ---------------------------------------------------------------------------
// Library changes after copying (TAD 4.3: "library updated" + "pull latest")
// ---------------------------------------------------------------------------

/** When the library entry or any of its items last changed. */
export function lastLibraryChange(entry: LibraryEntry): string {
  return entry.library_items.reduce((latest, i) => (i.updated_at > latest ? i.updated_at : latest), entry.updated_at)
}

/** The library entry changed after this resume copied it. */
export function isStale(resumeEntry: ResumeEntry, libraryEntry: LibraryEntry): boolean {
  if (!resumeEntry.source) return false
  return Date.parse(lastLibraryChange(libraryEntry)) > Date.parse(resumeEntry.source.syncedAt)
}

/**
 * Bring a resume entry up to date with the library. Resume-only wording is
 * kept: edited entry fields and edited blocks don't change. Unedited blocks
 * take the library's current text; blocks whose item was deleted stay.
 */
export function pullLatest(resumeEntry: ResumeEntry, libraryEntry: LibraryEntry, now: string): ResumeEntry {
  const items = new Map(libraryEntry.library_items.map((i) => [i.id, i]))
  return {
    ...resumeEntry,
    ...(resumeEntry.edited ? {} : entryFields(libraryEntry)),
    source: { entryId: libraryEntry.id, syncedAt: now },
    blocks: resumeEntry.blocks.map((b) => {
      if (b.edited || !b.source || !("itemId" in b.source)) return b
      const item = items.get(b.source.itemId)
      return item ? { ...b, text: item.text, ...itemLink(item) } : b
    }),
  }
}

/** The library link a point was copied with, if its item still exists. */
export function libraryLinkFor(block: ResumeBlock, items: Map<string, LibraryItem>): { link: string; linkLabel: string } | undefined {
  const item = block.source && "itemId" in block.source ? items.get(block.source.itemId) : undefined
  return item ? itemLink(item) : undefined
}

/** The library text a block was copied from, if it still exists. */
export function libraryTextFor(
  block: ResumeBlock,
  lookup: { items: Map<string, LibraryItem>; entries: Map<string, LibraryEntry>; skills: Map<string, Skill> },
): string | undefined {
  const s = block.source
  if (!s) return undefined
  if ("itemId" in s) return lookup.items.get(s.itemId)?.text
  if ("skillId" in s) return lookup.skills.get(s.skillId)?.name
  const entry = lookup.entries.get(s.entryId)
  return entry ? readDetails(entry.details).description : undefined
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

/** Sections with something to print, in order. Empty blocks and entries are skipped. */
export function printableSections(snapshot: ResumeSnapshot): ResumeSection[] {
  return snapshot.sections
    .map((s) => ({
      ...s,
      blocks: s.blocks.filter((b) => b.text.trim()),
      entries: s.entries
        .filter((e) => e.title.trim() || e.organization.trim())
        .map((e) => ({ ...e, blocks: e.blocks.filter((b) => b.text.trim()) })),
    }))
    .filter((s) => (isListSection(s.type) ? s.blocks.length > 0 : s.entries.length > 0))
}

/** "Jane Doe – Acme resume.pdf" style file name, safe for every OS. */
export function pdfFileName(title: string, versionNo?: number): string {
  const base = title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 100) || "Resume"
  return `${base}${versionNo ? ` v${versionNo}` : ""}.pdf`
}
