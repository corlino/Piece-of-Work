// @vitest-environment node
import path from "node:path"

import { renderToBuffer } from "@react-pdf/renderer"
import { createElement } from "react"
import { extractText, getDocumentProxy } from "unpdf"
import { describe, expect, it } from "vitest"

import { createSection, customBlock, customEntry, initialSnapshot } from "../lib/build"

import { registerResumeFonts, ResumeDocument } from "./resume-pdf"
import { FONT_DIR } from "./tokens"

describe("classic-v1 PDF", () => {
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
})
