import { describe, expect, it } from "vitest"

import { customEntry } from "../lib/build"
import { EMPTY_HEADER } from "../lib/snapshot"

import { contactParts, safeHref, titleLink } from "./contact"

describe("safeHref", () => {
  it("keeps web links and adds https:// to bare addresses", () => {
    expect(safeHref(" https://example.com/me ")).toBe("https://example.com/me")
    expect(safeHref("linkedin.com/in/sam")).toBe("https://linkedin.com/in/sam")
    expect(safeHref("www.example.co.uk")).toBe("https://www.example.co.uk")
  })

  it("refuses other schemes and text that isn't an address", () => {
    expect(safeHref("javascript:alert(1)")).toBeNull()
    expect(safeHref("mailto:sam@example.com")).toBeNull()
    expect(safeHref("data:text/html,hi")).toBeNull()
    expect(safeHref("my portfolio")).toBeNull()
    expect(safeHref("")).toBeNull()
  })
})

describe("contactParts", () => {
  it("shows readable addresses that link to the full URL", () => {
    const parts = contactParts({
      ...EMPTY_HEADER,
      email: "sam@example.com",
      phone: "555 0100",
      links: [
        { label: "LinkedIn", url: "https://www.linkedin.com/in/sam/" },
        { label: "Notes", url: "not a link" },
      ],
    })
    expect(parts).toEqual([
      { text: "sam@example.com", href: "mailto:sam@example.com" },
      { text: "555 0100", href: null },
      { text: "linkedin.com/in/sam", href: "https://www.linkedin.com/in/sam/" },
      { text: "not a link", href: null },
    ])
  })
})

describe("titleLink", () => {
  const entry = { ...customEntry(), title: "Budget app", link: "https://demo.example.com" }

  it("labels project links Demo and certification links Credential", () => {
    expect(titleLink("projects", entry)).toEqual({ label: "Demo", href: "https://demo.example.com" })
    expect(titleLink("certifications", entry)).toEqual({ label: "Credential", href: "https://demo.example.com" })
  })

  it("leaves other sections and unsafe links to the address line", () => {
    expect(titleLink("publications", entry)).toBeNull()
    expect(titleLink("projects", { ...entry, link: "javascript:alert(1)" })).toBeNull()
    expect(titleLink("projects", { ...entry, link: "" })).toBeNull()
  })
})
