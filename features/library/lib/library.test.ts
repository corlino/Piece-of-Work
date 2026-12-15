import { describe, expect, it } from "vitest"

import { formatMonth, formatRange, fromMonth, isMonth, toMonth } from "./dates"
import { moveItem, nextSortOrder } from "./items"
import { emptyEntryForm, entryFormSchema, entryToForm, formToEntry, parseTools, readDetails } from "./schema"
import { buildLibraryView, compareEntries, entryMatches } from "./search"
import type { LibraryEntry, SkillWithLinks } from "./types"

function entry(over: Partial<LibraryEntry> = {}): LibraryEntry {
  return {
    id: crypto.randomUUID(),
    user_id: "u",
    category: "experience",
    title: "Product Designer",
    organization: "Northwind",
    location: null,
    employment_type: null,
    start_date: "2021-03-01",
    end_date: null,
    is_current: false,
    details: {},
    sort_order: 0,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    library_items: [],
    skill_links: [],
    ...over,
  }
}

function item(id: string, sort_order: number) {
  return { id, sort_order, created_at: `2026-01-0${sort_order || 1}T00:00:00Z` }
}

describe("month dates", () => {
  it("converts between stored dates and form months", () => {
    expect(toMonth("2024-03-01")).toBe("2024-03")
    expect(toMonth(null)).toBe("")
    expect(fromMonth("2024-03")).toBe("2024-03-01")
    expect(fromMonth("")).toBeNull()
    expect(fromMonth("2024-")).toBeNull()
    expect(isMonth("2024-13")).toBe(false)
  })

  it("formats months and ranges", () => {
    expect(formatMonth("2024-03-01")).toBe("Mar 2024")
    expect(formatRange({ start_date: "2021-03-01", end_date: null, is_current: true })).toBe("Mar 2021 – Present")
    expect(formatRange({ start_date: "2021-03-01", end_date: "2023-06-01", is_current: false })).toBe(
      "Mar 2021 – Jun 2023",
    )
    expect(formatRange({ start_date: "2023-06-01", end_date: null, is_current: false })).toBe("Jun 2023")
    expect(formatRange({ start_date: null, end_date: null, is_current: false })).toBe("")
  })
})

describe("entry form", () => {
  it("requires a title, named for the category", () => {
    const res = entryFormSchema.safeParse(emptyEntryForm("education"))
    expect(res.success).toBe(false)
    expect(res.error?.issues[0].message).toBe("Enter the degree or qualification.")
  })

  it("requires the text of a summary", () => {
    const res = entryFormSchema.safeParse(emptyEntryForm("summary"))
    expect(res.error?.issues.map((i) => i.path[0])).toEqual(["description"])
  })

  it("rejects half-filled dates and an end before the start", () => {
    const base = { ...emptyEntryForm("experience"), title: "Designer" }
    expect(entryFormSchema.safeParse({ ...base, start: "2024-" }).error?.issues[0].path).toEqual(["start"])
    const backwards = entryFormSchema.safeParse({ ...base, start: "2024-05", end: "2023-01" })
    expect(backwards.error?.issues[0].message).toBe("End date can't be before start date.")
    // A current role has no end date to compare.
    expect(entryFormSchema.safeParse({ ...base, start: "2024-05", end: "2023-01", is_current: true }).success).toBe(
      true,
    )
  })

  it("checks links", () => {
    const base = { ...emptyEntryForm("certification"), title: "CPACC" }
    expect(entryFormSchema.safeParse({ ...base, credential_url: "example.com" }).success).toBe(false)
    expect(entryFormSchema.safeParse({ ...base, credential_url: "https://example.com/c/1" }).success).toBe(true)
  })

  it("saves only the fields a category uses", () => {
    const row = formToEntry({
      ...emptyEntryForm("experience"),
      title: " Designer ",
      organization: "Northwind",
      employment_type: "full_time",
      start: "2021-03",
      end: "2023-01",
      is_current: true,
      description: "Led design.",
      tools: "Figma, figma, Miro",
      url: "https://ignored.example",
    })
    expect(row).toMatchObject({
      title: "Designer",
      organization: "Northwind",
      employment_type: "full_time",
      start_date: "2021-03-01",
      end_date: null,
      is_current: true,
      details: { description: "Led design.", tools: ["Figma", "Miro"] },
    })
    expect(row.details).not.toHaveProperty("url")

    const language = formToEntry({ ...emptyEntryForm("language"), title: "French", level: "Fluent", start: "2020-01" })
    expect(language).toMatchObject({ start_date: null, organization: null, details: { level: "Fluent" } })

    const project = formToEntry({
      ...emptyEntryForm("project"),
      title: "Budget app",
      tools: "React, Supabase",
      url: "https://demo.example.com",
    })
    expect(project.details).toEqual({ tools: ["React", "Supabase"], url: "https://demo.example.com" })

    const award = formToEntry({ ...emptyEntryForm("award"), title: "Best in show", start: "2022-05", end: "2023-01" })
    expect(award).toMatchObject({ start_date: "2022-05-01", end_date: null, is_current: false })
  })

  it("round-trips a saved entry back into the form", () => {
    const e = entry({ end_date: "2023-01-01", details: { description: "Hi", tools: ["Figma", "Miro"] } })
    expect(entryToForm(e)).toMatchObject({ start: "2021-03", end: "2023-01", tools: "Figma, Miro", description: "Hi" })
  })

  it("reads details defensively", () => {
    expect(readDetails(null)).toEqual({})
    expect(readDetails({ tools: ["a", 2], description: 5 })).toMatchObject({ tools: ["a"], description: undefined })
  })

  it("parses tools from commas or lines", () => {
    expect(parseTools("Figma,\n Miro , ,FIGMA")).toEqual(["Figma", "Miro"])
  })
})

describe("search and order", () => {
  const skills: SkillWithLinks[] = [
    {
      id: "s1",
      user_id: "u",
      name: "Accessibility",
      description: null,
      proficiency: 4,
      created_at: "",
      updated_at: "",
      skill_links: [],
    },
  ]
  const names = new Map([["s1", "Accessibility"]])

  it("matches every word across title, items and linked skills", () => {
    const e = entry({
      library_items: [
        {
          id: "i",
          user_id: "u",
          entry_id: "e",
          kind: "achievement",
          text: "Cut onboarding time by 40%",
          sort_order: 1,
          link: null,
          link_label: null,
          created_at: "",
          updated_at: "",
        },
      ],
      skill_links: [{ skill_id: "s1" }],
    })
    expect(entryMatches(e, "", names)).toBe(true)
    expect(entryMatches(e, "northwind onboarding", names)).toBe(true)
    expect(entryMatches(e, "accessibility", names)).toBe(true)
    expect(entryMatches(e, "northwind banking", names)).toBe(false)
  })

  it("ignores accents and case", () => {
    expect(entryMatches(entry({ title: "Résumé Writer" }), "RESUME", names)).toBe(true)
  })

  it("puts current roles first, then the most recent", () => {
    const old = entry({ title: "old", start_date: "2015-01-01", end_date: "2017-01-01" })
    const recent = entry({ title: "recent", start_date: "2018-01-01", end_date: "2021-01-01" })
    const now = entry({ title: "now", start_date: "2021-02-01", is_current: true })
    expect([old, now, recent].sort(compareEntries).map((e) => e.title)).toEqual(["now", "recent", "old"])
  })

  it("splits entries into tabs", () => {
    const view = buildLibraryView(
      [entry(), entry({ category: "certification" }), entry({ category: "language" }), entry({ category: "education" })],
      skills,
      "",
    )
    expect(Object.fromEntries(Object.entries(view.entries).map(([k, v]) => [k, v.length]))).toEqual({
      experience: 1,
      education: 1,
      certifications: 1,
      additional: 1,
    })
    expect(view.skills).toHaveLength(1)
    expect(buildLibraryView([], skills, "design").skills).toHaveLength(0)
  })
})

describe("item order", () => {
  it("adds new items at the end", () => {
    expect(nextSortOrder([])).toBe(1)
    expect(nextSortOrder([item("a", 1), item("b", 3)])).toBe(4)
  })

  it("moves an item and saves only what changed", () => {
    const items = [item("a", 1), item("b", 2), item("c", 3)]
    expect(moveItem(items, "c", -1)).toEqual([
      { id: "c", sort_order: 2 },
      { id: "b", sort_order: 3 },
    ])
    expect(moveItem(items, "a", -1)).toEqual([])
    expect(moveItem(items, "c", 1)).toEqual([])
  })

  it("renumbers ties so a move always works", () => {
    const tied = [item("a", 0), item("b", 0)]
    tied[1].created_at = "2026-01-02T00:00:00Z"
    expect(moveItem(tied, "b", -1)).toEqual([
      { id: "b", sort_order: 1 },
      { id: "a", sort_order: 2 },
    ])
  })
})
