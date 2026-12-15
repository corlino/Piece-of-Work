import { describe, expect, it } from "vitest"

import { createMatcher } from "@/features/ai/lib/match"
import type { AnalysisResult } from "@/features/ai/lib/schemas"
import type { LibraryEntry, LibraryItem, SkillWithLinks } from "@/features/library/lib/types"

import { checkDraft, checkParagraph, pickedContext, researchFacts, researchText, suggestPicks, type Picks } from "./ai"
import { fakeLetterDraft, fakeParagraph } from "./fake"
import { readLetter } from "./snapshot"

const T = "2026-01-01T00:00:00.000Z"
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`

function item(n: number, entryId: string, text: string, kind: LibraryItem["kind"] = "achievement"): LibraryItem {
  return { id: uuid(n), entry_id: entryId, user_id: uuid(0), kind, text, link: null, link_label: null, sort_order: n, created_at: T, updated_at: T }
}

function entry(n: number, title: string, items: [number, string, LibraryItem["kind"]?][]): LibraryEntry {
  const id = uuid(n)
  return {
    id,
    user_id: uuid(0),
    category: "experience",
    title,
    organization: "Acme",
    location: null,
    start_date: "2021-03-01",
    end_date: null,
    is_current: true,
    employment_type: null,
    sort_order: n,
    details: {},
    created_at: T,
    updated_at: T,
    library_items: items.map(([i, text, kind]) => item(i, id, text, kind ?? "achievement")),
    skill_links: [],
  } as LibraryEntry
}

const skill = (n: number, name: string) =>
  ({ id: uuid(n), user_id: uuid(0), name, description: null, proficiency: null, created_at: T, updated_at: T, skill_links: [] }) as SkillWithLinks

const designer = entry(1, "Product Designer", [
  [11, "Ran user research sessions with 40 customers", "responsibility"],
  [12, "Cut checkout drop-off by 18% through usability testing"],
  [13, "Organised the office book club", "responsibility"],
])
const analyst = entry(2, "Data Analyst", [[21, "Built SQL dashboards for the sales team"]])
const entries = [designer, analyst]
const skills = [skill(31, "Figma"), skill(32, "Excel"), skill(33, "User research")]

const analysis: AnalysisResult = {
  jobDescription: "Senior Product Designer at Beta. You need user research and usability testing. Figma a plus.",
  extraction: {
    role: "Senior Product Designer",
    essential: [{ id: "R1", text: "User research experience" }],
    preferred: [{ id: "P1", text: "Figma" }],
    responsibilities: [],
    keywords: [
      { term: "user research", relevance: "essential" },
      { term: "usability testing", relevance: "essential" },
      { term: "Figma", relevance: "preferred" },
    ],
  },
  extractedBy: { provider: "gemini", model: "test" },
  recommendations: [
    { id: "rec-1", type: "include_item", targets: [{ kind: "item", entryId: uuid(2), itemId: uuid(21) }], requirements: [], keyword: "", suggestion: "", section: "", reason: "" },
  ],
  recommendedBy: { provider: "gemini", model: "test" },
  libraryHash: "x",
  recommendedAt: T,
  dropped: 0,
}

const matcher = createMatcher([])

describe("suggestPicks", () => {
  it("ticks points that use the job's keywords or were recommended, and matching skills", () => {
    const picks = suggestPicks(analysis, entries, skills, matcher)
    expect([...picks.itemIds].sort()).toEqual([uuid(11), uuid(12), uuid(21)])
    expect(picks.itemIds).not.toContain(uuid(13))
    expect(picks.skillIds.sort()).toEqual([uuid(31), uuid(33)].sort())
    expect(picks.entryIds.sort()).toEqual([uuid(1), uuid(2)].sort())
  })

  it("ticks nothing when the library has nothing relevant", () => {
    const none = suggestPicks({ ...analysis, recommendations: [] }, [entry(5, "Chef", [[51, "Cooked dinner"]])], [skill(52, "Knife skills")], matcher)
    expect(none).toEqual({ entryIds: [], itemIds: [], skillIds: [] })
  })
})

const picks: Picks = { entryIds: [], itemIds: [uuid(12), uuid(21)], skillIds: [uuid(31)] }

describe("pickedContext", () => {
  it("sends only the picked points, under their entry headings, with short ids", () => {
    const ctx = pickedContext(entries, skills, picks)
    expect(ctx.text).toContain("[E1] Professional experience · Product Designer · Acme")
    expect(ctx.text).toContain("[I1] (achievement) Cut checkout drop-off by 18%")
    expect(ctx.text).toContain("[I2] (achievement) Built SQL dashboards")
    expect(ctx.text).toContain("[S1] Figma")
    expect(ctx.text).not.toContain("40 customers")
    expect(ctx.text).not.toContain("book club")
    expect(ctx.ids.get("I1")).toBe(uuid(12))
    expect(ctx.ids.get("S1")).toBe(uuid(31))
  })
})

describe("checkParagraph", () => {
  const ctx = pickedContext(entries, skills, picks)

  it("keeps known citations as real ids and drops invented ones", () => {
    const checked = checkParagraph({ text: "I cut drop-off by 18%.", cites: ["I1", "[S1]", "I99"] }, ctx, "")
    expect(checked.sources).toEqual([uuid(12), uuid(31)])
    expect(checked.dropped).toBe(1)
    expect(checked.warnings).toEqual([])
  })

  it("flags numbers that are in neither the library nor the job description", () => {
    const checked = checkParagraph({ text: "I cut drop-off by 25% for 3 teams in 2021.", cites: ["I1"] }, ctx, "Lead 3 teams")
    // 2021 is the entry's start date, 3 is in the job description.
    expect(checked.warnings).toEqual(["mentions 25, which isn't in your library or the job description"])
  })

  it("replaces short ids in the prose and flags placeholders", () => {
    const checked = checkParagraph({ text: "As [I1] shows, I'd suit [Company Name].", cites: [] }, ctx, "")
    expect(checked.text).toContain("“Cut checkout drop-off by 18% through usability testing”")
    expect(checked.warnings).toEqual(["has a placeholder to fill in"])
  })
})

describe("checkDraft", () => {
  const ctx = pickedContext(entries, skills, picks)

  it("orders paragraphs, keeps one opening and closing, and drops blank ones", () => {
    const { paragraphs, warnings, dropped } = checkDraft(
      {
        paragraphs: [
          { role: "closing", text: "Let's talk.", cites: [] },
          { role: "opening", text: "I'm applying.", cites: [] },
          { role: "body", text: "I cut drop-off by 18%.", cites: ["I1", "I42"] },
          { role: "body", text: "   ", cites: [] },
          { role: "opening", text: "A second opening.", cites: [] },
        ],
      },
      ctx,
      "",
    )
    expect(paragraphs.map((p) => [p.role, p.text])).toEqual([
      ["opening", "I'm applying."],
      ["body", "I cut drop-off by 18%."],
      ["closing", "Let's talk."],
    ])
    expect(paragraphs[1].sources).toEqual([uuid(12)])
    expect(paragraphs.every((p) => !p.edited && p.id)).toBe(true)
    expect(dropped).toBe(1)
    expect(warnings).toEqual([])
  })

  it("passes the recorded answers through the checks cleanly", () => {
    const draft = checkDraft(fakeLetterDraft(ctx, "Senior Product Designer", "Beta", "standard"), ctx, analysis.jobDescription)
    expect(draft.paragraphs.map((p) => p.role)).toEqual(["opening", "body", "body", "closing"])
    expect(draft.dropped).toBe(1)
    expect(draft.warnings).toEqual([])
    expect(draft.paragraphs[0].text).toContain("Senior Product Designer role at Beta")

    const rewrite = checkParagraph(fakeParagraph(ctx, "Old text", ""), ctx, "")
    expect(rewrite.dropped).toBe(1)
    expect(rewrite.text).toMatch(/^Rewritten: /)
  })
})

describe("company research", () => {
  const extraction = {
    role: "Designer",
    essential: [],
    preferred: [],
    responsibilities: [],
    keywords: [],
    company: ["Makes budgeting apps", "Serves 2 million families", "Remote-first", "Founded in Vancouver"].map((text, i) => ({ id: `C${i + 1}`, text })),
  }

  it("uses the posting's first facts until the person changes the ticks", () => {
    expect(researchFacts({ facts: null, angle: "" }, extraction)).toEqual(["Makes budgeting apps", "Serves 2 million families", "Remote-first"])
    expect(researchFacts({ facts: ["Founded in Vancouver"], angle: "" }, extraction)).toEqual(["Founded in Vancouver"])
    expect(researchFacts({ facts: [], angle: "" }, extraction)).toEqual([])
    expect(researchFacts({ facts: null, angle: "" }, { ...extraction, company: undefined })).toEqual([])
  })

  it("writes the research block, empty when there's nothing", () => {
    const text = researchText({ facts: ["Remote-first"], angle: "I use their app every week." }, extraction)
    expect(text).toBe("Facts about the company:\n- Remote-first\n\nIn the person's own words:\nI use their app every week.")
    expect(researchText({ facts: [], angle: "  " }, extraction)).toBe("")
  })

  it("allows numbers from the research, and the fake draft uses it", () => {
    const ctx = pickedContext([], [], { entryIds: [], itemIds: [], skillIds: [] })
    const research = researchText({ facts: null, angle: "" }, extraction)
    const draft = fakeLetterDraft(ctx, "Designer", "Acme", "short", research)
    expect(draft.paragraphs[0].text).toContain("What draws me: Makes budgeting apps.")
    const said = checkParagraph({ text: "You serve 2 million families.", cites: [] }, ctx, research)
    expect(said.warnings).toEqual([])
    expect(checkParagraph({ text: "You serve 3 million families.", cites: [] }, ctx, research).warnings).toHaveLength(1)
  })

  it("reads older letters as having no research", () => {
    const old = readLetter({
      template: "letter-v1",
      header: { name: "", headline: "", email: "", phone: "", location: "", links: [] },
      date: "",
      recipient: { name: "", title: "", company: "", address: "" },
      greeting: "",
      paragraphs: [],
      signOff: "",
      signature: "",
    })
    expect(old?.research).toEqual({ facts: null, angle: "" })
  })
})
