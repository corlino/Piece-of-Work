import { describe, expect, it } from "vitest"

import type { LibraryEntry, LibraryItem, Skill } from "@/features/library/lib/types"

import {
  createSection,
  entryFromLibrary,
  initialSnapshot,
  isStale,
  libraryLinkFor,
  moveById,
  pdfFileName,
  printableSections,
  pullLatest,
  toggleItem,
  toggleLibraryEntry,
  toggleSkill,
} from "./build"
import { readSnapshot, snapshotSchema } from "./snapshot"
import { linkFields, linkLabel } from "@/features/library/lib/links"

const T0 = "2026-01-01T00:00:00.000Z"
const T1 = "2026-02-01T00:00:00.000Z"
const ENTRY_ID = "00000000-0000-4000-8000-000000000001"
const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`

function item(n: number, kind: LibraryItem["kind"], text: string, sort_order = n): LibraryItem {
  return {
    id: uid(100 + n),
    user_id: uid(9),
    entry_id: ENTRY_ID,
    kind,
    text,
    sort_order,
    link: null,
    link_label: null,
    created_at: T0,
    updated_at: T0,
  }
}

function libraryEntry(overrides: Partial<LibraryEntry> = {}): LibraryEntry {
  return {
    id: ENTRY_ID,
    user_id: uid(9),
    category: "experience",
    title: "Product Designer",
    organization: "Acme",
    location: "Vancouver",
    employment_type: "full_time",
    start_date: "2021-03-01",
    end_date: null,
    is_current: true,
    details: { description: "Led design for checkout.", tools: ["Figma", "Dovetail"] },
    sort_order: 0,
    created_at: T0,
    updated_at: T0,
    library_items: [
      item(1, "achievement", "Cut drop-off by 18%"),
      item(2, "responsibility", "Ran research"),
      item(3, "responsibility", "Owned the design system"),
    ],
    skill_links: [],
    ...overrides,
  }
}

const skill: Skill = {
  id: uid(200),
  user_id: uid(9),
  name: "Prototyping",
  description: null,
  proficiency: 4,
  created_at: T0,
  updated_at: T0,
}

describe("copying library content", () => {
  it("copies an entry with its items, responsibilities first", () => {
    const e = entryFromLibrary(libraryEntry(), T0)
    expect(e).toMatchObject({
      source: { entryId: ENTRY_ID, syncedAt: T0 },
      title: "Product Designer",
      organization: "Acme",
      dates: "Mar 2021 – Present",
      description: "Led design for checkout.",
      tools: "Figma, Dovetail",
      edited: false,
    })
    expect(e.blocks.map((b) => b.text)).toEqual(["Ran research", "Owned the design system", "Cut drop-off by 18%"])
    expect(e.blocks[0].source).toEqual({ itemId: uid(102) })
  })

  it("formats certification dates as issued and expiry", () => {
    const e = entryFromLibrary(
      libraryEntry({ category: "certification", start_date: "2022-05-01", end_date: "2025-05-01", is_current: false }),
      T0,
    )
    expect(e.dates).toBe("May 2022 · Expires May 2025")
  })

  it("builds a valid starting snapshot from the profile", () => {
    const s = initialSnapshot({ full_name: "Sam Lee", email: "sam@example.com", phone: null, location: null, links: [{ label: "Portfolio", url: "https://sam.example" }, "junk"] })
    expect(s.header).toMatchObject({ name: "Sam Lee", email: "sam@example.com", phone: "", links: [{ label: "Portfolio", url: "https://sam.example" }] })
    expect(s.sections.map((x) => x.type)).toEqual(["summary", "experience", "education", "skills"])
    expect(snapshotSchema.safeParse(s).success).toBe(true)
  })
})

describe("selecting content", () => {
  it("adds and removes a library entry", () => {
    const lib = libraryEntry()
    const added = toggleLibraryEntry(createSection("experience"), lib, T0)
    expect(added.entries).toHaveLength(1)
    expect(toggleLibraryEntry(added, lib, T0).entries).toHaveLength(0)
  })

  it("re-adds a deselected item in its library position, keeping custom blocks in place", () => {
    const lib = libraryEntry()
    let e = entryFromLibrary(lib, T0)
    const owned = lib.library_items[2]
    e = toggleItem(e, lib, owned)
    expect(e.blocks.map((b) => b.text)).toEqual(["Ran research", "Cut drop-off by 18%"])
    e = { ...e, blocks: [{ id: "c", source: null, text: "Custom line", edited: true }, ...e.blocks] }
    e = toggleItem(e, lib, owned)
    expect(e.blocks.map((b) => b.text)).toEqual(["Custom line", "Ran research", "Owned the design system", "Cut drop-off by 18%"])
  })

  it("toggles skills", () => {
    const s = toggleSkill(createSection("skills"), skill)
    expect(s.blocks).toEqual([expect.objectContaining({ text: "Prototyping", source: { skillId: skill.id } })])
    expect(toggleSkill(s, skill).blocks).toEqual([])
  })

  it("moves by id and ignores moves past the ends", () => {
    const list = [{ id: "a" }, { id: "b" }, { id: "c" }]
    expect(moveById(list, "c", -1).map((x) => x.id)).toEqual(["a", "c", "b"])
    expect(moveById(list, "a", -1)).toBe(list)
    expect(moveById(list, "c", 1)).toBe(list)
  })
})

describe("snapshot integrity (PRD 11.3)", () => {
  it("is not changed by later library edits", () => {
    const lib = libraryEntry()
    const e = entryFromLibrary(lib, T0)
    lib.library_items[1].text = "Ran weekly research"
    lib.title = "Senior Product Designer"
    expect(e.title).toBe("Product Designer")
    expect(e.blocks[0].text).toBe("Ran research")
  })

  it("flags an entry whose library source changed after it was copied", () => {
    const lib = libraryEntry()
    const e = entryFromLibrary(lib, T0)
    expect(isStale(e, lib)).toBe(false)
    const changed = { ...lib, library_items: [{ ...lib.library_items[1], text: "New", updated_at: T1 }, ...lib.library_items] }
    expect(isStale(e, changed)).toBe(true)
  })

  it("pulls the latest library text but keeps resume-only wording", () => {
    const lib = libraryEntry()
    let e = entryFromLibrary(lib, T0)
    e = { ...e, blocks: e.blocks.map((b, i) => (i === 1 ? { ...b, text: "My tailored line", edited: true } : b)) }
    const changed = libraryEntry({
      title: "Senior Product Designer",
      updated_at: T1,
      library_items: lib.library_items.map((i) => ({ ...i, text: `${i.text}!`, updated_at: T1 })),
    })
    const pulled = pullLatest(e, changed, T1)
    expect(pulled.title).toBe("Senior Product Designer")
    expect(pulled.source?.syncedAt).toBe(T1)
    expect(pulled.blocks.map((b) => b.text)).toEqual(["Ran research!", "My tailored line", "Cut drop-off by 18%!"])
    expect(isStale(pulled, changed)).toBe(false)
  })

  it("copies a point's link and label, and pulls changes to them unless the point was edited", () => {
    const base = libraryEntry()
    const lib = { ...base, library_items: base.library_items.map((i, n) => (n === 0 ? { ...i, link: "colinoneill.design/case", link_label: "Case study" } : i)) }
    const e = entryFromLibrary(lib, T0)
    expect(e.blocks.map((b) => [b.link, b.linkLabel])).toEqual([
      ["", ""],
      ["", ""],
      ["colinoneill.design/case", "Case study"],
    ])
    const edited = { ...e, blocks: e.blocks.map((b, i) => (i === 1 ? { ...b, link: "mine.example.com", edited: true } : b)) }
    const changed = { ...lib, library_items: lib.library_items.map((i) => ({ ...i, link: "new.example.com", link_label: "Demo", updated_at: T1 })) }
    const pulled = pullLatest(edited, changed, T1)
    expect(pulled.blocks.map((b) => [b.link, b.linkLabel])).toEqual([
      ["new.example.com", "Demo"],
      ["mine.example.com", ""],
      ["new.example.com", "Demo"],
    ])
    expect(libraryLinkFor(pulled.blocks[1], new Map(changed.library_items.map((i) => [i.id, i])))).toEqual({ link: "new.example.com", linkLabel: "Demo" })
    // Older snapshots have no link fields and still read.
    expect(readSnapshot({ ...initialSnapshot(null), sections: [{ ...createSection("custom"), blocks: [{ id: "b", source: null, text: "x", edited: true }] }] })).not.toBeNull()
  })

  it("stores blank link fields as null and reads a blank label as Link", () => {
    expect(linkFields("  ", "Demo")).toEqual({ link: null, link_label: null })
    expect(linkFields(" example.com ", "  ")).toEqual({ link: "example.com", link_label: null })
    expect(linkFields("example.com", " Case study ")).toEqual({ link: "example.com", link_label: "Case study" })
    expect(linkLabel(null)).toBe("Link")
    expect(linkLabel("Demo")).toBe("Demo")
  })

  it("keeps edited entry fields when pulling", () => {
    const e = { ...entryFromLibrary(libraryEntry(), T0), title: "Designer (contract)", edited: true }
    expect(pullLatest(e, libraryEntry({ title: "Other", updated_at: T1 }), T1).title).toBe("Designer (contract)")
  })
})

describe("reading and printing", () => {
  it("reads an empty draft as an empty resume, and rejects a broken one", () => {
    expect(readSnapshot({})?.sections).toEqual([])
    expect(readSnapshot({ template: "classic-v1", sections: "nope" })).toBeNull()
  })

  it("reads older resumes as the Classic design at the Standard size", () => {
    const old: Record<string, unknown> = { ...initialSnapshot(null) }
    delete old.design
    delete old.size
    expect(readSnapshot(old)).toMatchObject({ design: "classic", size: "standard" })
    expect(readSnapshot({ ...old, design: "accent", size: "compact" })).toMatchObject({ design: "accent", size: "compact" })
    expect(readSnapshot({ ...old, design: "neon" })).toBeNull()
  })

  it("skips empty sections, entries and blocks", () => {
    const s = initialSnapshot(null)
    const exp = toggleLibraryEntry(s.sections[1], libraryEntry(), T0)
    exp.entries[0].blocks.push({ id: "x", source: null, text: "   ", edited: true })
    const printable = printableSections({ ...s, sections: [s.sections[0], exp] })
    expect(printable.map((x) => x.type)).toEqual(["experience"])
    expect(printable[0].entries[0].blocks).toHaveLength(3)
  })

  it("makes safe PDF file names", () => {
    expect(pdfFileName('Acme: "Designer"/UX')).toBe("Acme Designer UX.pdf")
    expect(pdfFileName("  ", 3)).toBe("Resume v3.pdf")
  })
})
