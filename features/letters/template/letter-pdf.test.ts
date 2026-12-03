// @vitest-environment node
import path from "node:path"

import { renderToBuffer } from "@react-pdf/renderer"
import { createElement } from "react"
import { extractText, getDocumentProxy } from "unpdf"
import { describe, expect, it } from "vitest"

import { DESIGN_IDS, SIZE_IDS } from "@/features/resumes/lib/snapshot"
import { registerResumeFonts } from "@/features/resumes/template/resume-pdf"
import { FONT_DIR } from "@/features/resumes/template/tokens"

import { initialLetter } from "../lib/build"

import { LetterDocument } from "./letter-pdf"

describe("letter PDF", () => {
  it("renders the letter as real text in reading order, without blank paragraphs", async () => {
    registerResumeFonts(path.join(process.cwd(), "public", FONT_DIR))
    const letter = initialLetter(
      { full_name: "Sam Lee", email: "sam@example.com", phone: null, location: "Vancouver, BC", links: [] },
      { title: "Product Designer", company: "Acme" },
      new Date(2026, 11, 1),
    )
    letter.paragraphs[0].text = "I'm applying for the Product Designer role at Acme."
    letter.paragraphs[1].text = "At Beta I cut checkout drop-off by 18%."
    letter.paragraphs[3].text = "I'd welcome the chance to talk."

    const element = createElement(LetterDocument, { letter, title: "Test" }) as unknown as Parameters<typeof renderToBuffer>[0]
    const pdf = await renderToBuffer(element)
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-")

    const { text, totalPages } = await extractText(await getDocumentProxy(new Uint8Array(pdf)), { mergePages: true })
    expect(totalPages).toBe(1)
    const order = [
      "Sam Lee",
      "December 1, 2026",
      "Acme",
      "Dear Hiring Manager,",
      "applying for the Product Designer role",
      "drop-off by 18%",
      "chance to talk",
      "Sincerely,",
    ]
    let at = -1
    for (const s of order) {
      const i = text.indexOf(s, at + 1)
      expect(i, s).toBeGreaterThan(at)
      at = i
    }
    expect(text.lastIndexOf("Sam Lee")).toBeGreaterThan(text.indexOf("Sincerely,"))
  }, 30_000)

  it("renders in every design and size on one page", async () => {
    registerResumeFonts(path.join(process.cwd(), "public", FONT_DIR))
    const letter = initialLetter({ full_name: "Sam Lee", email: "sam@example.com", phone: null, location: null, links: [] }, null, new Date(2026, 11, 1))
    letter.paragraphs[0].text = "I'm applying for the Product Designer role."
    for (const design of DESIGN_IDS) {
      for (const size of SIZE_IDS) {
        const element = createElement(LetterDocument, { letter: { ...letter, design, size }, title: "Test" }) as unknown as Parameters<typeof renderToBuffer>[0]
        const { text, totalPages } = await extractText(await getDocumentProxy(new Uint8Array(await renderToBuffer(element))), { mergePages: true })
        expect(totalPages, `${design} ${size}`).toBe(1)
        expect(text.toLowerCase().indexOf("sam lee"), `${design} ${size}`).toBeLessThan(text.indexOf("Product Designer role"))
      }
    }
  }, 60_000)
})
