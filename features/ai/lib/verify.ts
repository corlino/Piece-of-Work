import { SECTION_LABEL, SECTION_TYPES, type SectionType } from "@/features/resumes/lib/snapshot"

import type { Extraction, ExtractionOutput, Recommendation, RecommendationsOutput, Target } from "./schemas"
import { dedupeKeywords, normalizeTerm, type Matcher } from "./match"

/**
 * The grounding checks in code (TAD 6.1 step 4). The model may only point at
 * things that exist; anything else is dropped before it reaches the user.
 */

const clean = (s: string) => s.replace(/\s+/g, " ").trim()

/**
 * The models see short ids (E2, I14, S3, B7) and sometimes repeat them in prose
 * ("your library's [I4]"). Swap each known id for the words it stands for.
 */
export function replaceIds(text: string, labels: Map<string, string>): string {
  return text
    .replace(/\[?\b([EISB]\d{1,4})\b\]?/g, (match, id: string) => {
      const label = labels.get(id)
      if (!label) return match
      const short = label.length > 90 ? `${label.slice(0, 87).trimEnd()}…` : label
      return `“${short}”`
    })
    .replace(/\s+/g, " ")
    .trim()
}

function list(values: string[], max: number, prefix: string) {
  const seen = new Set<string>()
  return values
    .map(clean)
    .filter((v) => v && !seen.has(v.toLowerCase()) && seen.add(v.toLowerCase()))
    .slice(0, max)
    .map((text, i) => ({ id: `${prefix}${i + 1}`, text: text.slice(0, 400) }))
}

/** Give requirements stable ids and tidy the model's lists. */
export function normalizeExtraction(output: ExtractionOutput, matcher: Matcher): Extraction {
  return {
    role: clean(output.role).slice(0, 200),
    essential: list(output.essential, 20, "R"),
    preferred: list(output.preferred, 20, "P"),
    responsibilities: list(output.responsibilities, 20, "D"),
    keywords: dedupeKeywords(
      output.keywords.map((k) => ({ term: clean(k.term).slice(0, 60), relevance: k.relevance })).filter((k) => k.term),
      matcher,
    ).slice(0, 40),
    company: list(output.company ?? [], 8, "C"),
  }
}

/** Numbers in `text` (18%, 2021, 3x) that don't appear in `source`. */
export function newNumbers(text: string, source: string): string[] {
  const found = (s: string) => new Set((s.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(",", ".")))
  const allowed = found(source)
  return [...found(text)].filter((n) => !allowed.has(n))
}

function sectionType(name: string): SectionType | null {
  const n = name.trim().toLowerCase()
  if (!n) return null
  const byLabel = SECTION_TYPES.find((t) => SECTION_LABEL[t].toLowerCase() === n || t === n)
  if (byLabel) return byLabel
  if (n.startsWith("volunteer")) return "volunteer"
  if (n.startsWith("certification") || n.startsWith("licen")) return "certifications"
  if (n.startsWith("project")) return "projects"
  if (n.startsWith("award") || n.startsWith("honou") || n.startsWith("honor")) return "awards"
  if (n.startsWith("publication")) return "publications"
  if (n.startsWith("language")) return "languages"
  if (n.startsWith("skill")) return "skills"
  if (n.startsWith("summary") || n.startsWith("profile")) return "summary"
  if (n.startsWith("education")) return "education"
  if (n.startsWith("experience") || n.startsWith("work")) return "experience"
  return null
}

export type VerifyInput = {
  output: RecommendationsOutput
  ids: Map<string, Target>
  /** The library text behind each short id, for the rewrite check. */
  sources: Map<string, string>
  requirementIds: Set<string>
  /** Section types the resume already has. */
  sections: Set<SectionType>
}

/**
 * Keep only recommendations that cite real library ids of the right kind.
 * Rewrites must cite exactly one item and may not add numbers that the
 * item doesn't have, which catches the commonest kind of invented result.
 */
export function verifyRecommendations({ output, ids, sources, requirementIds, sections }: VerifyInput): {
  recommendations: Recommendation[]
  dropped: number
} {
  const kept: Recommendation[] = []
  const seen = new Set<string>()
  let dropped = 0

  for (const r of output.recommendations.slice(0, 40)) {
    const cited = r.cites.map((c) => c.replace(/[[\]\s]/g, "").toUpperCase())
    const known = cited.filter((c) => ids.has(c))
    const targets = known.map((c) => ids.get(c)!)
    const requirements = [...new Set(r.requirements.map((q) => q.replace(/[[\]\s]/g, "").toUpperCase()))].filter((q) =>
      requirementIds.has(q),
    )
    const base = { requirements, reason: replaceIds(clean(r.reason), sources).slice(0, 600), keyword: "", suggestion: "", section: "" }
    let rec: Omit<Recommendation, "id"> | null = null

    if (cited.length !== known.length && r.type !== "missing_section") {
      dropped++
      continue
    }

    switch (r.type) {
      case "include_entry": {
        const entries = targets.filter((t) => t.kind === "entry")
        if (entries.length) rec = { ...base, type: r.type, targets: entries.slice(0, 1) }
        break
      }
      case "include_item": {
        const items = targets.filter((t) => t.kind === "item")
        if (items.length) rec = { ...base, type: r.type, targets: items.slice(0, 5) }
        break
      }
      case "highlight_skill": {
        const skills = targets.filter((t) => t.kind === "skill")
        if (skills.length) rec = { ...base, type: r.type, targets: skills.slice(0, 8) }
        break
      }
      case "reword":
      case "work_in_keyword": {
        const suggestion = clean(r.suggestion).slice(0, 600)
        const itemIds = known.filter((c) => ids.get(c)!.kind === "item")
        if (itemIds.length !== 1 || !suggestion) break
        const source = sources.get(itemIds[0]) ?? ""
        if (newNumbers(suggestion, source).length > 0) break
        // Same words as the library item (only case, punctuation or a hyphen changed): nothing to suggest.
        if (normalizeTerm(suggestion) === normalizeTerm(source)) break
        rec = {
          ...base,
          type: r.type,
          targets: [ids.get(itemIds[0])!],
          suggestion,
          keyword: r.type === "work_in_keyword" ? clean(r.keyword).slice(0, 60) : "",
        }
        break
      }
      case "missing_section": {
        const type = sectionType(r.section)
        if (type && !sections.has(type)) rec = { ...base, type: r.type, targets: targets.slice(0, 8), section: SECTION_LABEL[type] }
        break
      }
    }

    if (!rec) {
      dropped++
      continue
    }
    const key = `${rec.type}:${JSON.stringify(rec.targets)}:${rec.section}`
    if (seen.has(key)) continue
    seen.add(key)
    kept.push({ ...rec, id: `rec-${kept.length + 1}` })
  }
  return { recommendations: kept, dropped }
}
