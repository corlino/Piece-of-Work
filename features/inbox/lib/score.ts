import { z } from "zod"

import type { LibraryEntry, Skill } from "@/features/library/lib/types"

import { hasPhrase } from "./filter"
import { clip } from "./text"
import { LEVELS, type InboxItem, type InboxLevel } from "./types"

/** Postings scored per AI call, and per request (PRD 3.8 step 5). */
export const SCORE_BATCH = 10
export const SCORE_LIMIT = 20
/** Description characters the model sees per posting. */
const DESCRIPTION_CHARS = 1_800

export const scoreOutput = z.object({
  postings: z.array(
    z.object({
      id: z.string(),
      level: z.enum(LEVELS),
      years: z.number().int().min(0).max(40).nullable(),
      fit: z.number().int().min(0).max(100),
      reason: z.string(),
    }),
  ),
})
export type ScoreOutput = z.infer<typeof scoreOutput>

export type ScoredPosting = { id: string; level: InboxLevel; years: number | null; fit: number; reason: string }

type Scorable = Pick<InboxItem, "id" | "title" | "company" | "location" | "remote" | "description">

/** Postings under short ids (J1…), so the model never sees or invents row ids. */
export function postingsContext(items: Scorable[]): { text: string; ids: Map<string, string> } {
  const ids = new Map<string, string>()
  const text = items
    .map((item, i) => {
      const id = `J${i + 1}`
      ids.set(id, item.id)
      const where = [item.location, item.remote ? "remote" : null].filter(Boolean).join(", ")
      return `<posting id="${id}">\nTitle: ${item.title}\nCompany: ${item.company}${where ? `\nLocation: ${where}` : ""}\n${clip(item.description ?? "(no description)", DESCRIPTION_CHARS)}\n</posting>`
    })
    .join("\n\n")
  return { text, ids }
}

const yearOf = (date: string | null) => date?.slice(0, 4) ?? ""

/** A short profile of the person from their library: roles, education, skills. */
export function profileText(entries: LibraryEntry[], skills: Pick<Skill, "name">[]): string {
  const lines: string[] = []
  for (const e of entries) {
    if (e.category === "summary") {
      const point = e.library_items[0]?.text
      if (point) lines.push(`Summary: ${clip(point, 400)}`)
      continue
    }
    const dates = e.start_date || e.end_date || e.is_current ? ` (${yearOf(e.start_date)}–${e.is_current ? "now" : yearOf(e.end_date)})` : ""
    const head = `- ${e.category}: ${e.title}${e.organization ? `, ${e.organization}` : ""}${dates}`
    const points = [...e.library_items]
      .sort((a, b) => a.sort_order - b.sort_order)
      .slice(0, 3)
      .map((i) => `    ${clip(i.text, 200)}`)
    lines.push([head, ...points].join("\n"))
  }
  if (skills.length) lines.push(`Skills: ${skills.map((s) => s.name).join(", ")}`)
  return clip(lines.join("\n"), 6_000)
}

/** Keep one answer per posting sent, with its row id; drop unknown ids and blank reasons. */
export function readScores(output: ScoreOutput, ids: Map<string, string>): ScoredPosting[] {
  const seen = new Set<string>()
  return output.postings.flatMap((p) => {
    const rowId = ids.get(p.id.replace(/[[\]\s]/g, "").toUpperCase())
    if (!rowId || seen.has(rowId)) return []
    seen.add(rowId)
    const reason = p.reason.replace(/\s+/g, " ").trim()
    return [{ id: rowId, level: p.level, years: p.years, fit: p.fit, reason: clip(reason || "No reason given.", 240) }]
  })
}

/** Deterministic stand-in for the model when AI_PROVIDER=fake. */
export function fakeScores(items: Scorable[]): ScoreOutput {
  return {
    postings: items.map((item, i) => {
      const level: InboxLevel = hasPhrase(item.title, "intern")
        ? "intern"
        : ["associate", "junior", "jr", "entry level", "graduate"].some((w) => hasPhrase(item.title, w))
          ? "associate"
          : ["senior", "lead", "staff", "principal"].some((w) => hasPhrase(item.title, w))
            ? "senior"
            : "unknown"
      return {
        id: `J${i + 1}`,
        level,
        years: level === "associate" ? 1 : null,
        fit: level === "senior" ? 30 : 72,
        reason: "Matches the design work in your library.",
      }
    }),
  }
}
