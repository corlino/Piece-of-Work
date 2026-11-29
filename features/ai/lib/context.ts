import { CATEGORY } from "@/features/library/lib/categories"
import { readDetails } from "@/features/library/lib/schema"
import type { LibraryEntry, Skill } from "@/features/library/lib/types"
import { entryFields, hasItem, hasSkill, libraryItemsInOrder, printableSections } from "@/features/resumes/lib/build"
import { SECTION_LABEL, type ResumeSnapshot } from "@/features/resumes/lib/snapshot"

import type { Target } from "./schemas"

/**
 * The compact text the models read (TAD 6.1). Library rows and resume blocks
 * get short ids such as E2, I14, S3 or B7, which models copy far more
 * reliably than UUIDs and which cost fewer tokens. The server keeps the map
 * back to real ids and drops anything that cites an id not in it.
 *
 * Only what the task needs is included; contact details never are.
 */

export type LibraryContext = { text: string; ids: Map<string, Target>; sources: Map<string, string> }

function oneLine(text: string, max = 400): string {
  const flat = text.replace(/\s+/g, " ").trim()
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat
}

export function libraryContext(entries: LibraryEntry[], skills: Skill[], resume: ResumeSnapshot): LibraryContext {
  const ids = new Map<string, Target>()
  const sources = new Map<string, string>()
  const lines: string[] = []
  let itemCount = 0
  const inResume = (entryId: string) =>
    resume.sections.flatMap((s) => s.entries).find((e) => e.source?.entryId === entryId)
  const skillsSection = resume.sections.filter((s) => s.type === "skills")

  entries.forEach((entry, e) => {
    const eid = `E${e + 1}`
    ids.set(eid, { kind: "entry", entryId: entry.id })
    const f = entryFields(entry)
    const d = readDetails(entry.details)
    const inRes = inResume(entry.id)
    const head = [CATEGORY[entry.category].label, f.title, f.organization, f.dates].filter(Boolean).join(" · ")
    const description = entry.category === "summary" ? d.description : f.description
    sources.set(eid, [f.title, f.organization, description].filter(Boolean).join(" "))
    lines.push(`[${eid}] ${oneLine(head, 200)}${inRes ? " (in resume)" : ""}`)
    if (description) lines.push(`    ${oneLine(description)}`)
    if (f.tools) lines.push(`    Tools: ${oneLine(f.tools, 200)}`)
    libraryItemsInOrder(entry).forEach((item) => {
      const iid = `I${++itemCount}`
      ids.set(iid, { kind: "item", entryId: entry.id, itemId: item.id })
      sources.set(iid, item.text)
      const used = inRes && hasItem(inRes, item.id)
      lines.push(`    [${iid}] (${item.kind}) ${oneLine(item.text)}${used ? " (in resume)" : ""}`)
    })
  })

  if (skills.length) lines.push("Skills:")
  skills.forEach((skill, i) => {
    const sid = `S${i + 1}`
    ids.set(sid, { kind: "skill", skillId: skill.id })
    sources.set(sid, skill.name)
    const used = skillsSection.some((s) => hasSkill(s, skill.id))
    lines.push(`  [${sid}] ${oneLine(skill.name, 80)}${used ? " (in resume)" : ""}`)
  })

  return { text: lines.join("\n"), ids, sources }
}

export type ResumeContext = { text: string; blocks: Map<string, string>; sectionTitles: string[] }

/** A resume as numbered lines for the critique. Header contact details are left out. */
export function resumeContext(snapshot: ResumeSnapshot): ResumeContext {
  const blocks = new Map<string, string>()
  const lines: string[] = []
  const add = (text: string, indent = "") => {
    const id = `B${blocks.size + 1}`
    blocks.set(id, text)
    lines.push(`${indent}[${id}] ${oneLine(text, 600)}`)
  }
  if (snapshot.header.headline.trim()) lines.push(`Headline: ${oneLine(snapshot.header.headline, 200)}`)
  const sections = printableSections(snapshot)
  for (const s of sections) {
    lines.push(`## ${s.title || SECTION_LABEL[s.type]}`)
    if (s.type === "skills") {
      s.blocks.forEach((b) => add(b.text, "  "))
      continue
    }
    s.blocks.forEach((b) => add(b.text, "  "))
    for (const e of s.entries) {
      add([e.title, e.organization, e.location, e.dates, e.detail].filter((x) => x.trim()).join(" · "), "  ")
      if (e.description.trim()) add(e.description, "    ")
      e.blocks.forEach((b) => add(b.text, "    - "))
      if (e.tools.trim()) add(`Tools: ${e.tools}`, "    ")
    }
  }
  return { text: lines.join("\n"), blocks, sectionTitles: sections.map((s) => s.title || SECTION_LABEL[s.type]) }
}

/** A stable fingerprint of the library, so stale recommendations can be spotted. */
export function libraryFingerprint(entries: LibraryEntry[], skills: Skill[]): string {
  const parts = [
    ...entries.map((e) => `${e.id}:${e.updated_at}:${e.library_items.map((i) => `${i.id}@${i.updated_at}`).sort().join(",")}`),
    ...skills.map((s) => `${s.id}:${s.updated_at}`),
  ].sort()
  // FNV-1a, enough to notice a change; not a security boundary.
  let h = 0x811c9dc5
  for (const ch of parts.join("|")) {
    h ^= ch.charCodeAt(0)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return `${parts.length}-${h.toString(16)}`
}
