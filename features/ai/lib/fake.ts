import type { LibraryContext, ResumeContext } from "./context"
import { tokens } from "./match"
import { RUBRIC } from "./score"
import type { CritiqueOutput, Extraction, ExtractionOutput, RecommendationsOutput } from "./schemas"

/**
 * Deterministic stand-ins for the model, used when AI_PROVIDER=fake (TAD 11:
 * pull-request runs use recorded responses, not the free quota). They read
 * the same inputs the model would and answer in the same shapes, so the
 * whole pipeline, including the grounding checks, runs for real.
 */

const VOCABULARY = [
  "user research",
  "design systems",
  "Figma",
  "accessibility",
  "prototyping",
  "usability testing",
  "stakeholder management",
  "A/B testing",
  "SQL",
  "TypeScript",
  "React",
  "cross-functional",
  "data analysis",
  "project management",
]

export function fakeExtraction(jobDescription: string): ExtractionOutput {
  const lines = jobDescription.split(/\r?\n/).map((l) => l.trim())
  const out: ExtractionOutput = { role: lines.find(Boolean) ?? "Role", essential: [], preferred: [], responsibilities: [], keywords: [], company: [] }
  let bucket: "essential" | "preferred" | "responsibilities" | "company" | null = null
  for (const line of lines) {
    if (!line) continue
    const lower = line.toLowerCase()
    const bullet = /^[-*•]/.test(line)
    if (!bullet) {
      if (/^(about|who we are|our mission)\b/.test(lower)) bucket = "company"
      else if (/nice|prefer|bonus/.test(lower)) bucket = "preferred"
      else if (/require|must|qualif/.test(lower)) bucket = "essential"
      else if (/you will|responsib|duties/.test(lower)) bucket = "responsibilities"
      // An About section is usually prose, not bullets.
      else if (bucket === "company") out.company.push(line)
      continue
    }
    if (bucket) out[bucket].push(line.replace(/^[-*•]\s*/, ""))
  }
  const text = jobDescription.toLowerCase()
  for (const term of VOCABULARY) {
    if (!text.includes(term.toLowerCase())) continue
    const inList = (list: string[]) => list.some((l) => l.toLowerCase().includes(term.toLowerCase()))
    out.keywords.push({
      term,
      relevance: inList(out.essential) ? "essential" : inList(out.preferred) ? "preferred" : "supporting",
    })
  }
  return out
}

const overlap = (a: string, b: string) => {
  const words = new Set(tokens(a).filter((w) => w.length > 3))
  return tokens(b).some((w) => words.has(w))
}

export function fakeRecommendations(extraction: Extraction, library: LibraryContext): RecommendationsOutput {
  const lines = library.text.split("\n")
  const inResume = new Set(lines.filter((l) => l.endsWith("(in resume)")).map((l) => /\[([A-Z]\d+)\]/.exec(l)?.[1]))
  const requirements = [...extraction.essential, ...extraction.preferred]
  const keywords = extraction.keywords.map((k) => k.term).join(" ")
  const recs: RecommendationsOutput["recommendations"] = []
  const relevantTo = (text: string) => requirements.filter((r) => overlap(r.text, text)).map((r) => r.id)
  const base = { keyword: "", suggestion: "", section: "" }

  for (const [id, target] of library.ids) {
    const text = library.sources.get(id) ?? ""
    const reqs = relevantTo(`${text} ${keywords}`)
    if (target.kind === "entry" && !inResume.has(id) && reqs.length) {
      recs.push({ ...base, type: "include_entry", cites: [id], requirements: reqs, reason: `This entry relates to ${reqs[0]}.` })
    }
    if (target.kind === "item" && !inResume.has(id) && overlap(text, keywords)) {
      recs.push({ ...base, type: "include_item", cites: [id], requirements: reqs, reason: "This point matches a job keyword." })
    }
    if (target.kind === "skill" && !inResume.has(id) && overlap(text, keywords)) {
      recs.push({ ...base, type: "highlight_skill", cites: [id], requirements: reqs, reason: "The job asks for this skill." })
    }
  }
  const firstUsedItem = [...library.ids].find(([id, t]) => t.kind === "item" && inResume.has(id))
  if (firstUsedItem) {
    const [id] = firstUsedItem
    const text = (library.sources.get(id) ?? "").replace(/\.$/, "")
    recs.push({
      ...base,
      type: "reword",
      cites: [id],
      requirements: [],
      suggestion: `${text}, working closely with product and engineering`,
      reason: "Shows the collaboration the job stresses.",
    })
  }
  // An invented citation, which the grounding check must drop.
  recs.push({ ...base, type: "include_item", cites: ["I999"], requirements: [], reason: "Made up." })
  return { recommendations: recs }
}

export function fakeCritique(extraction: Extraction, resume: ResumeContext): CritiqueOutput {
  const blocks = [...resume.blocks]
  return {
    assessment: "The resume shows relevant experience for this role. Some essential requirements are not shown yet.",
    ratings: Object.values(RUBRIC)
      .flat()
      .map((c, i) => ({ criterion: c.key, rating: i % 3 === 0 ? 2 : 3, evidence: blocks[0]?.[1].slice(0, 80) ?? "Nothing yet" })),
    requirements: extraction.essential.map((r) => ({ id: r.id, blocks: blocks.filter(([, t]) => overlap(r.text, t)).map(([id]) => id) })),
    strengths: ["Clear, outcome-focused points."],
    recommendations: [
      {
        text: "Lead with the point that best shows the job's top requirement.",
        blocks: blocks.slice(0, 1).map(([id]) => id),
        requirements: extraction.essential.slice(0, 1).map((r) => r.id),
      },
    ],
  }
}
