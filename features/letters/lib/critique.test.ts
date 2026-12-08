import { describe, expect, it } from "vitest"

import { createMatcher } from "@/features/ai/lib/match"
import type { Extraction } from "@/features/ai/lib/schemas"

import { paragraph } from "./build"
import {
  buildLetterCritique,
  LETTER_CATEGORY_LABEL,
  LETTER_CATEGORY_WEIGHT,
  LETTER_OVERALL_METHOD,
  LETTER_RUBRIC,
  LETTER_SCORE_CATEGORIES,
  lengthCheck,
  letterContext,
  letterCritiqueResultSchema,
  letterOverallScore,
  type LetterCritiqueOutput,
  type LetterRubricCategory,
} from "./critique"
import { fakeLetterCritique } from "./fake"
import { emptyLetter, type LetterSnapshot } from "./snapshot"

const extraction: Extraction = {
  role: "Senior Product Designer",
  essential: [
    { id: "R1", text: "User research experience" },
    { id: "R2", text: "Accessibility audits" },
  ],
  preferred: [{ id: "P1", text: "Figma" }],
  responsibilities: [],
  keywords: [
    { term: "user research", relevance: "essential" },
    { term: "accessibility", relevance: "essential" },
    { term: "Figma", relevance: "preferred" },
  ],
}

const letter: LetterSnapshot = {
  ...emptyLetter(),
  greeting: "Dear Hiring Manager,",
  paragraphs: [
    paragraph("opening", "I'd like to apply for the Senior Product Designer role."),
    paragraph("body", ""),
    paragraph("body", "I ran user research with 40 customers and cut drop-off by 25% in Figma."),
    paragraph("closing", "I'd welcome the chance to talk."),
  ],
}

const context = letterContext(letter)
const library = new Map([["I1", "Ran user research sessions with 40 customers"]])
const libraryIds = new Map([["I1", "00000000-0000-4000-8000-000000000011"]])
const matcher = createMatcher([])

const output: LetterCritiqueOutput = {
  assessment: "B2 shows research well; I1 is used.",
  ratings: [
    { criterion: "jf_priorities", rating: 4, evidence: "B2 names research" },
    { criterion: "JF_SPECIFIC", rating: 9, evidence: "names the role" },
    { criterion: "ev_examples", rating: 2, evidence: "one example" },
    { criterion: "made_up", rating: 4, evidence: "ignored" },
  ],
  requirements: [
    { id: "R1", paragraphs: ["[B2]", "B9"] },
    { id: "R2", paragraphs: [] },
  ],
  strengths: ["Specific numbers in B2."],
  recommendations: [
    { text: "Mention accessibility in B2, as I1 does.", paragraphs: ["B2", "B42"], requirements: ["R2", "R99"] },
    { text: "   ", paragraphs: [], requirements: [] },
  ],
}

describe("letterContext", () => {
  it("numbers only the paragraphs that print, with their role", () => {
    expect(context.text).toBe(
      "[B1] (opening) I'd like to apply for the Senior Product Designer role.\n\n[B2] (body) I ran user research with 40 customers and cut drop-off by 25% in Figma.\n\n[B3] (closing) I'd welcome the chance to talk.",
    )
    expect(context.paragraphs.get("B2")?.number).toBe(2)
  })
})

describe("buildLetterCritique", () => {
  const result = buildLetterCritique({ output, extraction, letter, context, matcher, versionNo: 3, library, libraryIds, allowedText: "" })

  it("counts requirements and keywords in code, ignoring unknown paragraph ids", () => {
    expect(result.requirements.map((r) => [r.id, r.shown])).toEqual([
      ["R1", true],
      ["R2", false],
    ])
    expect(result.requirements[0].evidence).toEqual([
      "Paragraph 2: I ran user research with 40 customers and cut drop-off by 25% in Figma.",
    ])
    const score = (c: string) => result.scores.find((s) => s.category === c)!.score
    expect(score("requirements_addressed")).toBe(50)
    // user research 3 + Figma 2 of 8.
    expect(score("keyword_alignment")).toBe(63)
    expect(result.keywords.find((k) => k.term === "accessibility")?.inLetter).toBe(false)
  })

  it("turns rubric ratings into scores, clamped, and skips unknown criteria", () => {
    const fit = result.scores.find((s) => s.category === "job_fit")!
    expect(fit.criteria.map((c) => [c.key, c.rating])).toEqual([
      ["jf_priorities", 4],
      ["jf_specific", 4],
    ])
    expect(fit.score).toBe(100)
    expect(fit.criteria[0].evidence).toBe("paragraph 2 names research")
    expect(result.scores.find((s) => s.category === "evidence")!.score).toBe(50)
    expect(result.scores.find((s) => s.category === "structure")!.score).toBeNull()
    expect(result.scores.map((s) => s.category)).toEqual([...LETTER_SCORE_CATEGORIES])
  })

  it("weights the overall score and leaves unscored categories out", () => {
    // job_fit 100×3, evidence 50×3, requirements 50×2, keywords 63×1 over weight 9.
    expect(result.overall).toBe(Math.round((300 + 150 + 100 + 63) / 9))
    expect(letterOverallScore([])).toBe(0)
  })

  it("writes ids in prose as words and keeps only known citations", () => {
    expect(result.assessment).toBe("paragraph 2 shows research well; “Ran user research sessions with 40 customers” is used.")
    expect(result.strengths).toEqual(["Specific numbers in paragraph 2."])
    expect(result.recommendations).toHaveLength(1)
    expect(result.recommendations[0].requirements).toEqual(["R2"])
    expect(result.recommendations[0].evidence).toHaveLength(1)
  })

  it("keeps the cited paragraphs' snapshot ids and the library rows a suggestion names, for Rewrite with this", () => {
    expect(result.recommendations[0].paragraphIds).toEqual([letter.paragraphs[2].id])
    expect(result.recommendations[0].sources).toEqual(["00000000-0000-4000-8000-000000000011"])
  })

  it("reads critiques stored before suggestions could be applied", () => {
    const old = { ...result, recommendations: [{ text: "Older advice", evidence: [], requirements: [] }] }
    const parsed = letterCritiqueResultSchema.parse(old)
    expect(parsed.recommendations[0]).toEqual({ text: "Older advice", evidence: [], requirements: [], paragraphIds: [], sources: [] })
  })

  it("flags numbers in neither the library nor the job description, and the length", () => {
    expect(result.checks).toEqual([
      "Paragraph 2 mentions 25, which isn't in your library or the job description.",
      "The letter is 30 words; most run 250 to 400.",
    ])
    expect(result.wordCount).toBe(30)
    expect(letterCritiqueResultSchema.safeParse(result).success).toBe(true)
  })
})

describe("lengthCheck", () => {
  it("notes letters well outside 250 to 400 words", () => {
    expect(lengthCheck(0)).toBeNull()
    expect(lengthCheck(320)).toBeNull()
    expect(lengthCheck(120)).toMatch(/120 words/)
    expect(lengthCheck(600)).toMatch(/trimming/)
  })
})

describe("rubric and labels", () => {
  it("covers every category, with unique criterion keys", () => {
    for (const c of LETTER_SCORE_CATEGORIES) {
      expect(LETTER_CATEGORY_LABEL[c]).toBeTruthy()
      expect(LETTER_CATEGORY_WEIGHT[c]).toBeGreaterThan(0)
      expect(LETTER_OVERALL_METHOD).toContain(LETTER_CATEGORY_LABEL[c])
    }
    const keys = Object.values(LETTER_RUBRIC).flat().map((c) => c.key)
    expect(new Set(keys).size).toBe(keys.length)
  })
})

describe("fakeLetterCritique", () => {
  it("runs through the checks cleanly, dropping its invented citation", () => {
    const fake = fakeLetterCritique(extraction, context, library)
    const result = buildLetterCritique({ output: fake, extraction, letter, context, matcher, versionNo: 1, library, libraryIds })
    expect(result.scores.every((s) => s.category === "requirements_addressed" || s.category === "keyword_alignment" || s.criteria.length === LETTER_RUBRIC[s.category as LetterRubricCategory].length)).toBe(true)
    expect(result.requirements.find((r) => r.id === "R1")?.shown).toBe(true)
    expect(result.recommendations[0].evidence).toHaveLength(1)
    expect(result.recommendations[0].text).toBe(
      "Open paragraph 1 with the result that best shows the job's top requirement, such as “Ran user research sessions with 40 customers”.",
    )
    expect(result.recommendations[0].paragraphIds).toEqual([letter.paragraphs[0].id])
    expect(result.recommendations[0].sources).toEqual(["00000000-0000-4000-8000-000000000011"])
  })
})
