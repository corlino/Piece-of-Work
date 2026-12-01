import { LENGTH, type LetterDraftOutput, type Length, type ParagraphOutput, type PickedContext } from "./ai"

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

export function fakeLetterDraft(context: PickedContext, role: string, company: string, length: Length): LetterDraftOutput {
  const { items, skills } = lines(context)
  const at = company ? ` at ${company}` : ""
  const lead = items[0]
  const paragraphs: LetterDraftOutput["paragraphs"] = [
    {
      role: "opening",
      text: `I'd like to apply for the ${role} role${at}. ${lead ? `Most relevant: ${sentence(lead[1])}.` : ""}`.trim(),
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
