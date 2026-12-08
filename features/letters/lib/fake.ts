import { tokens } from "@/features/ai/lib/match"
import type { Extraction } from "@/features/ai/lib/schemas"

import { LENGTH, type LetterDraftOutput, type Length, type ParagraphOutput, type PickedContext } from "./ai"
import { LETTER_RUBRIC, type LetterContext, type LetterCritiqueOutput } from "./critique"

/**
 * Deterministic stand-ins for the model when AI_PROVIDER=fake (TAD 11). They
 * read the same picked highlights and answer in the same shapes, so the
 * grounding checks run for real; each includes one invented citation that
 * the checks must drop.
 */

function lines(context: PickedContext) {
  const items = [...context.sources].filter(([id]) => id.startsWith("I"))
  const skills = [...context.sources].filter(([id]) => id.startsWith("S")).map(([, name]) => name)
  return { items, skills }
}

const sentence = (text: string) => text.trim().replace(/[.;:]+$/, "")

export function fakeLetterDraft(context: PickedContext, role: string, company: string, length: Length, research = ""): LetterDraftOutput {
  const { items, skills } = lines(context)
  const at = company ? ` at ${company}` : ""
  const lead = items[0]
  // The first line of the research that isn't a heading: a ticked fact or the person's own words.
  const known = research
    .split("\n")
    .map((l) => l.replace(/^- /, "").trim())
    .find((l) => l && !l.endsWith(":"))
  const paragraphs: LetterDraftOutput["paragraphs"] = [
    {
      role: "opening",
      text: `I'd like to apply for the ${role} role${at}. ${known ? `What draws me: ${sentence(known)}. ` : ""}${lead ? `Most relevant: ${sentence(lead[1])}.` : ""}`.trim(),
      cites: lead ? [lead[0]] : [],
    },
  ]
  for (let n = 0; n < LENGTH[length].body; n++) {
    const pair = items.slice(1 + n * 2, 3 + n * 2)
    const used = pair.length ? pair : items.slice(0, 1)
    paragraphs.push({
      role: "body",
      text: used.length ? used.map(([, t]) => `${sentence(t)}.`).join(" ") : "My experience fits what this role asks for.",
      cites: [...used.map(([id]) => id), ...(n === 0 ? ["I999"] : [])],
    })
  }
  paragraphs.push({
    role: "closing",
    text: `${skills.length ? `I'd bring ${skills.slice(0, 3).join(", ")} to the team. ` : ""}I'd welcome the chance to talk about the role.`,
    cites: [...context.sources.keys()].filter((id) => id.startsWith("S")).slice(0, 3),
  })
  return { paragraphs }
}

export function fakeParagraph(context: PickedContext, current: string, request: string): ParagraphOutput {
  const { items } = lines(context)
  const pick = items[items.length - 1]
  const base = pick ? `${sentence(pick[1])}.` : sentence(current) || "I'd welcome the chance to talk."
  return { text: request ? `${base} (Rewritten: ${sentence(request)}.)` : `Rewritten: ${base}`, cites: pick ? [pick[0], "I999"] : [] }
}

const overlap = (a: string, b: string) => {
  const words = new Set(tokens(a).filter((w) => w.length > 3))
  return tokens(b).some((w) => words.has(w))
}

export function fakeLetterCritique(extraction: Extraction, letter: LetterContext, library: Map<string, string> = new Map()): LetterCritiqueOutput {
  const paragraphs = [...letter.paragraphs]
  const point = [...library.keys()].find((id) => id.startsWith("I"))
  return {
    assessment: "The letter makes a clear case for this role. Some essential requirements aren't mentioned yet.",
    ratings: Object.values(LETTER_RUBRIC)
      .flat()
      .map((c, i) => ({ criterion: c.key, rating: i % 3 === 0 ? 2 : 3, evidence: paragraphs[0]?.[1].text.slice(0, 80) ?? "Nothing yet" })),
    requirements: extraction.essential.map((r) => ({
      id: r.id,
      paragraphs: paragraphs.filter(([, p]) => overlap(r.text, p.text)).map(([id]) => id),
    })),
    strengths: ["Specific examples drawn from your experience."],
    recommendations: [
      {
        text: `Open B1 with the result that best shows the job's top requirement${point ? `, such as ${point}` : ""}.`,
        paragraphs: [...paragraphs.slice(0, 1).map(([id]) => id), "B99"],
        requirements: extraction.essential.slice(0, 1).map((r) => r.id),
      },
    ],
  }
}
