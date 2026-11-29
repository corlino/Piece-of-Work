import type { LibraryEntry, SkillWithLinks } from "@/features/library/lib/types"
import {
  blockFromSkill,
  createSection,
  entryFromLibrary,
  hasItem,
  hasSkill,
  libraryItemsInOrder,
  sectionForCategory,
  toggleItem,
} from "@/features/resumes/lib/build"
import { SECTION_TYPES, type ResumeSection, type ResumeSnapshot, type SectionType } from "@/features/resumes/lib/snapshot"

import type { Recommendation, Target } from "./schemas"

/**
 * Accepting a recommendation (PRD 6.5, D5): it changes the resume only,
 * never the library. Pure, like the snapshot helpers.
 */

export type Library = { entriesById: Map<string, LibraryEntry>; skillsById: Map<string, SkillWithLinks> }

/** The resume's section of this type, created (in the usual order) if missing. */
function withSection(snapshot: ResumeSnapshot, type: SectionType): { snapshot: ResumeSnapshot; section: ResumeSection } {
  const existing = snapshot.sections.find((s) => s.type === type)
  if (existing) return { snapshot, section: existing }
  const section = createSection(type)
  const rank = (t: SectionType) => SECTION_TYPES.indexOf(t)
  const at = snapshot.sections.findIndex((s) => rank(s.type) > rank(type) && s.type !== "custom")
  const sections = [...snapshot.sections]
  sections.splice(at < 0 ? sections.length : at, 0, section)
  return { snapshot: { ...snapshot, sections }, section }
}

function replaceSection(snapshot: ResumeSnapshot, section: ResumeSection): ResumeSnapshot {
  return { ...snapshot, sections: snapshot.sections.map((s) => (s.id === section.id ? section : s)) }
}

function findResumeEntry(snapshot: ResumeSnapshot, entryId: string) {
  for (const section of snapshot.sections) {
    const entry = section.entries.find((e) => e.source?.entryId === entryId)
    if (entry) return { section, entry }
  }
  return null
}

/** Add a library entry, optionally with only some of its items. */
function addEntry(snapshot: ResumeSnapshot, entry: LibraryEntry, now: string, onlyItems?: string[]): ResumeSnapshot {
  if (findResumeEntry(snapshot, entry.id)) return snapshot
  const { snapshot: next, section } = withSection(snapshot, sectionForCategory(entry.category))
  const copy = entryFromLibrary(entry, now)
  const blocks = onlyItems ? copy.blocks.filter((b) => b.source && "itemId" in b.source && onlyItems.includes(b.source.itemId)) : copy.blocks
  return replaceSection(next, { ...section, entries: [...section.entries, { ...copy, blocks }] })
}

function addItem(snapshot: ResumeSnapshot, target: Extract<Target, { kind: "item" }>, library: Library, now: string): ResumeSnapshot {
  const libEntry = library.entriesById.get(target.entryId)
  const item = libEntry?.library_items.find((i) => i.id === target.itemId)
  if (!libEntry || !item) return snapshot
  const found = findResumeEntry(snapshot, libEntry.id)
  if (!found) return addEntry(snapshot, libEntry, now, [item.id])
  if (hasItem(found.entry, item.id)) return snapshot
  const entry = toggleItem(found.entry, libEntry, item)
  return replaceSection(snapshot, { ...found.section, entries: found.section.entries.map((e) => (e.id === entry.id ? entry : e)) })
}

function addSkill(snapshot: ResumeSnapshot, skillId: string, library: Library): ResumeSnapshot {
  const skill = library.skillsById.get(skillId)
  if (!skill) return snapshot
  const { snapshot: next, section } = withSection(snapshot, "skills")
  if (hasSkill(section, skill.id)) return next
  return replaceSection(next, { ...section, blocks: [...section.blocks, blockFromSkill(skill)] })
}

/** Use new wording for an item, adding the item first if the resume lacks it. */
function reword(snapshot: ResumeSnapshot, target: Extract<Target, { kind: "item" }>, text: string, library: Library, now: string) {
  const withItem = addItem(snapshot, target, library, now)
  return {
    ...withItem,
    sections: withItem.sections.map((s) => ({
      ...s,
      entries: s.entries.map((e) => ({
        ...e,
        blocks: e.blocks.map((b) =>
          b.source && "itemId" in b.source && b.source.itemId === target.itemId ? { ...b, text, edited: true } : b,
        ),
      })),
    })),
  }
}

export function applyRecommendation(snapshot: ResumeSnapshot, rec: Recommendation, library: Library, now: string): ResumeSnapshot {
  let next = snapshot
  if (rec.type === "missing_section") {
    const type = SECTION_TYPES.find((t) => rec.section && t === sectionTypeFor(rec.section))
    if (type) next = withSection(next, type).snapshot
  }
  for (const t of rec.targets) {
    if (t.kind === "entry") {
      const entry = library.entriesById.get(t.entryId)
      if (entry) next = addEntry(next, entry, now)
    } else if (t.kind === "item") {
      next = rec.type === "reword" || rec.type === "work_in_keyword" ? reword(next, t, rec.suggestion, library, now) : addItem(next, t, library, now)
    } else {
      next = addSkill(next, t.skillId, library)
    }
  }
  return next
}

function sectionTypeFor(label: string): SectionType | undefined {
  const map: Record<string, SectionType> = {
    Summary: "summary",
    Experience: "experience",
    Education: "education",
    Certifications: "certifications",
    Projects: "projects",
    Volunteering: "volunteer",
    Publications: "publications",
    Awards: "awards",
    Languages: "languages",
    Skills: "skills",
    "Additional information": "additional",
  }
  return map[label]
}

/** Whether the resume already reflects this recommendation. */
export function isApplied(snapshot: ResumeSnapshot, rec: Recommendation): boolean {
  const blocks = snapshot.sections.flatMap((s) => [...s.blocks, ...s.entries.flatMap((e) => e.blocks)])
  const itemBlock = (itemId: string) => blocks.find((b) => b.source && "itemId" in b.source && b.source.itemId === itemId)
  const checks = rec.targets.map((t) => {
    if (t.kind === "entry") return Boolean(findResumeEntry(snapshot, t.entryId))
    if (t.kind === "skill") return snapshot.sections.some((s) => s.type === "skills" && hasSkill(s, t.skillId))
    const block = itemBlock(t.itemId)
    if (rec.type === "reword" || rec.type === "work_in_keyword") return block?.text.trim() === rec.suggestion.trim()
    return Boolean(block)
  })
  if (rec.type === "missing_section") {
    const type = sectionTypeFor(rec.section)
    return Boolean(type && snapshot.sections.some((s) => s.type === type)) && checks.every(Boolean)
  }
  return checks.length > 0 && checks.every(Boolean)
}

/** The library text a recommendation is about, for showing alongside it. */
export function targetLabel(target: Target, library: Library): string | null {
  if (target.kind === "skill") return library.skillsById.get(target.skillId)?.name ?? null
  const entry = library.entriesById.get(target.entryId)
  if (!entry) return null
  if (target.kind === "entry") return [entry.title, entry.organization].filter(Boolean).join(" · ")
  return libraryItemsInOrder(entry).find((i) => i.id === target.itemId)?.text ?? null
}

