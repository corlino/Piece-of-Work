import { describe, expect, it } from "vitest"

import { initialLetter, letterFileName, letterText, paragraph, suggestedLetterTitle, wordCount } from "./build"
import { letterSchema, readLetter } from "./snapshot"

const profile = { full_name: "Sam Lee", email: "sam@example.com", phone: null, location: "Vancouver, BC", links: [{ label: "Site", url: "https://sam.design" }] }
const job = { title: "Product Designer", company: "Acme" }

describe("initialLetter", () => {
  it("starts from the profile and the job, and is a valid snapshot", () => {
    const letter = initialLetter(profile, job, new Date(2026, 11, 1))
    expect(letterSchema.safeParse(letter).success).toBe(true)
    expect(letter.header.name).toBe("Sam Lee")
    expect(letter.date).toBe("December 1, 2026")
    expect(letter.recipient.company).toBe("Acme")
    expect(letter.signature).toBe("Sam Lee")
    expect(letter.paragraphs.map((p) => p.role)).toEqual(["opening", "body", "body", "closing"])
  })

  it("suggests a title from the job", () => {
    expect(suggestedLetterTitle(job)).toBe("Product Designer – Acme cover letter")
    expect(suggestedLetterTitle(null)).toBe("")
  })
})

describe("letterText", () => {
  const letter = {
    ...initialLetter(profile, job, new Date(2026, 11, 1)),
    paragraphs: [paragraph("opening", "I'd like to apply."), paragraph("body", "  "), paragraph("closing", "Thank you.")],
  }

  it("lays the letter out as plain text and skips blank paragraphs", () => {
    expect(letterText(letter)).toBe(
      [
        "Sam Lee\nsam@example.com | Vancouver, BC | https://sam.design",
        "December 1, 2026",
        "Acme",
        "Dear Hiring Manager,",
        "I'd like to apply.",
        "Thank you.",
        "Sincerely,\nSam Lee",
      ].join("\n\n"),
    )
  })

  it("can leave out the header for pasting into a form", () => {
    expect(letterText(letter, { includeHeader: false }).startsWith("Dear Hiring Manager,")).toBe(true)
  })

  it("counts words in the paragraphs only", () => {
    expect(wordCount(letter)).toBe(6)
  })
})

describe("readLetter", () => {
  it("reads a new row's {} as an empty letter and refuses anything invalid", () => {
    expect(readLetter({})?.paragraphs).toEqual([])
    expect(readLetter({ template: "letter-v1" })).toBeNull()
    expect(readLetter([])).toBeNull()
  })
})

describe("letterFileName", () => {
  it("names the PDF after the title", () => {
    expect(letterFileName("Acme / cover letter", 2)).toBe("Acme cover letter v2.pdf")
    expect(letterFileName("")).toBe("Cover letter.pdf")
  })
})
