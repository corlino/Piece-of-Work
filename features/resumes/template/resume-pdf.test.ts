// @vitest-environment node
import path from "node:path"

import { renderToBuffer } from "@react-pdf/renderer"
import { createElement } from "react"
import { extractText, getDocumentProxy } from "unpdf"
import { describe, expect, it } from "vitest"

import { createSection, customBlock, customEntry, initialSnapshot } from "../lib/build"

import { registerResumeFonts, ResumeDocument } from "./resume-pdf"
import { DESIGN_IDS, SIZE_IDS } from "../lib/snapshot"

import { skillLines } from "./designs"
import { FONT_DIR } from "./tokens"

describe("resume PDF", () => {
  it("renders real, selectable text with headings in order", async () => {
    registerResumeFonts(path.join(process.cwd(), "public", FONT_DIR))
    const snapshot = initialSnapshot({ full_name: "Sam Lee", email: "sam@example.com", phone: null, location: "Vancouver, BC", links: [] })
    snapshot.sections[0].blocks.push(customBlock("Designer who ships accessible products."))
    snapshot.sections[1].entries.push({
      ...customEntry(),
      title: "Product Designer",
      organization: "Acme",
      dates: "Mar 2021 – Present",
      blocks: [customBlock("Cut checkout drop-off by 18%"), customBlock("Ran weekly research")],
      link: "javascript:alert(1)",
    })
    const skills = createSection("skills")
    skills.blocks.push(customBlock("Prototyping"), customBlock("Accessibility"))
    snapshot.sections[3] = skills

    const element = createElement(ResumeDocument, { snapshot, title: "Test" }) as unknown as Parameters<typeof renderToBuffer>[0]
    const pdf = await renderToBuffer(element)
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-")

    const { text, totalPages } = await extractText(await getDocumentProxy(new Uint8Array(pdf)), { mergePages: true })
    expect(totalPages).toBe(1)
    for (const s of ["Sam Lee", "SUMMARY", "EXPERIENCE", "Product Designer", "Cut checkout drop-off by 18%", "SKILLS", "Prototyping, Accessibility"]) {
      expect(text).toContain(s)
    }
    expect(text.indexOf("SUMMARY")).toBeLessThan(text.indexOf("EXPERIENCE"))
    expect(text.indexOf("EXPERIENCE")).toBeLessThan(text.indexOf("SKILLS"))
    // The empty Education section is left out.
    expect(text).not.toContain("EDUCATION")
  }, 30_000)

  it("makes links clickable, with project links as Demo after the title", async () => {
    registerResumeFonts(path.join(process.cwd(), "public", FONT_DIR))
    const snapshot = initialSnapshot({
      full_name: "Sam Lee",
      email: "sam@example.com",
      phone: null,
      location: null,
      links: [{ label: "LinkedIn", url: "https://www.linkedin.com/in/sam/" }],
    })
    const projects = createSection("projects")
    projects.entries.push({ ...customEntry(), title: "Budget app", link: "https://demo.example.com/budget" })
    snapshot.sections = [projects]

    const element = createElement(ResumeDocument, { snapshot, title: "Test" }) as unknown as Parameters<typeof renderToBuffer>[0]
    const doc = await getDocumentProxy(new Uint8Array(await renderToBuffer(element)))
    const { text } = await extractText(doc, { mergePages: true })
    // ATS parsers read the readable address in the header and "Demo" after the title.
    expect(text).toContain("linkedin.com/in/sam")
    expect(text).toMatch(/Budget app\s*–\s*Demo/)
    expect(text).not.toContain("demo.example.com")

    const links = (await (await doc.getPage(1)).getAnnotations()).map((a: { url?: string }) => a.url).filter(Boolean)
    expect(links).toEqual(
      expect.arrayContaining(["mailto:sam@example.com", "https://www.linkedin.com/in/sam/", "https://demo.example.com/budget"]),
    )
  }, 30_000)

  it("ends a point with its label, linked to its address", async () => {
    registerResumeFonts(path.join(process.cwd(), "public", FONT_DIR))
    const snapshot = initialSnapshot({ full_name: "Sam Lee", email: null, phone: null, location: null, links: [] })
    snapshot.sections[1].entries.push({
      ...customEntry(),
      title: "Product Designer",
      blocks: [
        { ...customBlock("Redesigned the wait times platform"), link: "example.com/case-study", linkLabel: "Case study" },
        { ...customBlock("Ran weekly research"), link: "example.com/research" },
        { ...customBlock("Shipped the app"), link: "javascript:alert(1)", linkLabel: "Bad" },
      ],
    })
    const element = createElement(ResumeDocument, { snapshot, title: "Test" }) as unknown as Parameters<typeof renderToBuffer>[0]
    const doc = await getDocumentProxy(new Uint8Array(await renderToBuffer(element)))
    const { text } = await extractText(doc, { mergePages: true })
    expect(text).toMatch(/wait times platform\s+Case study/)
    expect(text).toMatch(/weekly research\s+Link/)
    expect(text).not.toContain("Bad")
    expect(text).not.toContain("example.com")
    const links = (await (await doc.getPage(1)).getAnnotations()).map((a: { url?: string }) => a.url).filter(Boolean)
    expect(links).toEqual(["https://example.com/case-study", "https://example.com/research"])
  }, 30_000)

  it("reads cleanly in every design and size", async () => {
    registerResumeFonts(path.join(process.cwd(), "public", FONT_DIR))
    const snapshot = initialSnapshot({ full_name: "Sam Lee", email: "sam@example.com", phone: null, location: "Vancouver, BC", links: [] })
    snapshot.header.headline = "Product Designer"
    snapshot.sections[0].blocks.push(customBlock("Designer who ships accessible products."))
    snapshot.sections[1].entries.push({
      ...customEntry(),
      title: "Product Designer",
      organization: "Acme",
      location: "Remote",
      description: "A payments company.",
      dates: "Mar 2021 – Present",
      blocks: [customBlock("Cut checkout drop-off by 18%")],
    })
    const skills = createSection("skills")
    skills.blocks.push(customBlock("Design tools: Figma, FigJam"), customBlock("Research: Interviews"))
    snapshot.sections[3] = skills

    for (const design of DESIGN_IDS) {
      for (const size of SIZE_IDS) {
        const element = createElement(ResumeDocument, { snapshot: { ...snapshot, design, size }, title: "Test" }) as unknown as Parameters<typeof renderToBuffer>[0]
        const { text: raw } = await extractText(await getDocumentProxy(new Uint8Array(await renderToBuffer(element))), { mergePages: true })
        // Accent prints the name in capitals; ATS parsers read it either way.
        const text = raw.replace("SAM LEE", "Sam Lee")
        const where = `${design} ${size}`
        // Headings stay whole words (wide letter-spacing extracts as "S U M M A R Y"), in reading order.
        const order = ["Sam Lee", "SUMMARY", "EXPERIENCE", "Product Designer", "Acme", "Cut checkout drop-off by 18%", "SKILLS", "Design tools: Figma, FigJam", "Research: Interviews"]
        let at = -1
        for (const s of order) {
          const i = text.indexOf(s, at + 1)
          expect(i, `${where}: ${s}`).toBeGreaterThan(at)
          at = i
        }
        expect(text, where).toContain("A payments company.")
        expect(text, where).toContain("Remote")
      }
    }
  }, 60_000)

  it("prints labelled skills one group per line, and plain skills as a list", () => {
    expect(skillLines([{ text: "Figma" }, { text: " Accessibility " }, { text: "" }])).toEqual([{ label: null, text: "Figma, Accessibility" }])
    expect(skillLines([{ text: "Design tools: Figma, FigJam" }, { text: "Prototyping" }])).toEqual([
      { label: "Design tools", text: "Figma, FigJam" },
      { label: null, text: "Prototyping" },
    ])
    expect(skillLines([])).toEqual([])
  })
})
