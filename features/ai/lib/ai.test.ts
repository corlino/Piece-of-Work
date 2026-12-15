import { describe, expect, it } from "vitest"

import type { LibraryEntry, LibraryItem, SkillWithLinks } from "@/features/library/lib/types"
import { createSection, entryFromLibrary } from "@/features/resumes/lib/build"
import { emptySnapshot, type ResumeSnapshot } from "@/features/resumes/lib/snapshot"

import { applyRecommendation, isApplied } from "./apply"
import { libraryContext, libraryFingerprint, resumeContext } from "./context"
import { fakeCritique, fakeExtraction, fakeRecommendations } from "./fake"
import { createMatcher, DEFAULT_SYNONYMS, matchKeywords, resumeText, libraryText, tokens } from "./match"
import { pacificDay, quotaState, readRateLimit } from "./quota"
import type { Recommendation } from "./schemas"
import { buildCritique, keywordAlignment, overallScore, rubricScore } from "./score"
import { newNumbers, normalizeExtraction, replaceIds, verifyRecommendations } from "./verify"

const T = "2026-01-01T00:00:00.000Z"
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`

function item(n: number, entryId: string, text: string, kind: LibraryItem["kind"] = "achievement"): LibraryItem {
  return { id: uuid(n), entry_id: entryId, user_id: uuid(0), kind, text, link: null, link_label: null, sort_order: n, created_at: T, updated_at: T }
}

function entry(n: number, title: string, items: [number, string][], category: LibraryEntry["category"] = "experience"): LibraryEntry {
  const id = uuid(n)
  return {
    id,
    user_id: uuid(0),
    category,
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
    library_items: items.map(([i, text]) => item(i, id, text)),
    skill_links: [],
  } as LibraryEntry
}

const skill = (n: number, name: string): SkillWithLinks => ({ id: uuid(n), user_id: uuid(0), name, description: null, proficiency: null, created_at: T, updated_at: T, skill_links: [] }) as SkillWithLinks

const designer = entry(1, "Product Designer", [
  [11, "Ran user research sessions with 40 customers"],
  [12, "Cut checkout drop-off by 18%"],
])
const analyst = entry(2, "Data Analyst", [[21, "Built SQL dashboards for the sales team"]])
const figma = skill(31, "Figma")
const sql = skill(32, "SQL")
const library = {
  entries: [designer, analyst],
  skills: [figma, sql],
  entriesById: new Map([designer, analyst].map((e) => [e.id, e])),
  skillsById: new Map([figma, sql].map((s) => [s.id, s])),
}

function resumeWith(...entries: LibraryEntry[]): ResumeSnapshot {
  const s = emptySnapshot()
  const experience = createSection("experience")
  return { ...s, sections: [{ ...experience, entries: entries.map((e) => entryFromLibrary(e, T)) }, createSection("skills")] }
}

describe("keyword matching", () => {
  it("folds case, punctuation and plurals", () => {
    expect(tokens("User Journeys, A/B tests & Node.js")).toEqual(["user", "journey", "a/b", "test", "node.js"])
  })

  it("treats synonyms as one term and matches whole words only", () => {
    const m = createMatcher(DEFAULT_SYNONYMS)
    expect(m.matches("UX", tokens("Led user experience reviews"))).toBe(true)
    expect(m.matches("user experience", tokens("Strong UX skills"))).toBe(true)
    expect(m.matches("SQL", tokens("PostgreSQL tuning"))).toBe(false)
    expect(m.matches("ML", tokens("HTML and CSS"))).toBe(false)
  })

  it("sets each keyword's status against the resume and the library", () => {
    const m = createMatcher([])
    const resume = resumeWith(designer)
    const result = matchKeywords(
      [
        { term: "user research", relevance: "essential" },
        { term: "SQL dashboards", relevance: "preferred" },
        { term: "Kubernetes", relevance: "supporting" },
      ],
      { resume: resumeText(resume), library: libraryText(library.entries, library.skills) },
      m,
    )
    expect(result.map((k) => k.status)).toEqual(["in_resume", "in_library", "not_found"])
  })

  it("never reads the resume header's contact details", () => {
    const s = resumeWith(designer)
    const words = resumeText({ ...s, header: { ...s.header, email: "kubernetes@example.com", headline: "Designer" } })
    expect(words).not.toContain("kubernetes@example.com")
    expect(words).toContain("designer")
  })
})

describe("extraction", () => {
  it("numbers requirements and removes duplicate keywords and synonyms", () => {
    const out = normalizeExtraction(
      {
        role: " Senior  Designer ",
        essential: ["5 years of design", "5 years of design", "Figma"],
        preferred: ["SQL"],
        responsibilities: [],
        keywords: [
          { term: "UX", relevance: "supporting" },
          { term: "user experience", relevance: "essential" },
          { term: "Figma", relevance: "essential" },
        ],
        company: ["Makes design tools for teams", " Makes design tools for teams ", ""],
      },
      createMatcher(DEFAULT_SYNONYMS),
    )
    expect(out.role).toBe("Senior Designer")
    expect(out.essential).toEqual([
      { id: "R1", text: "5 years of design" },
      { id: "R2", text: "Figma" },
    ])
    expect(out.preferred[0].id).toBe("P1")
    expect(out.keywords).toEqual([
      { term: "user experience", relevance: "essential" },
      { term: "Figma", relevance: "essential" },
    ])
    expect(out.company).toEqual([{ id: "C1", text: "Makes design tools for teams" }])
  })

  it("reads an About section in the fake extraction", () => {
    const out = fakeExtraction(["Designer", "About us", "We make budgeting apps for families.", "Requirements:", "- Figma"].join("\n"))
    expect(out.company).toEqual(["We make budgeting apps for families."])
    expect(out.essential).toEqual(["Figma"])
  })
})

describe("grounding check", () => {
  const ctx = libraryContext(library.entries, library.skills, resumeWith(designer))
  const verify = (recommendations: Parameters<typeof verifyRecommendations>[0]["output"]["recommendations"]) =>
    verifyRecommendations({
      output: { recommendations },
      ids: ctx.ids,
      sources: ctx.sources,
      requirementIds: new Set(["R1", "P1"]),
      sections: new Set(["experience", "skills"]),
    })
  const rec = { requirements: ["R1", "R9"], keyword: "", suggestion: "", section: "", reason: "Fits." }

  it("labels the library with short ids and marks what is already in the resume", () => {
    expect(ctx.text).toContain("[E1] Professional experience · Product Designer · Acme")
    expect(ctx.text).toMatch(/\[I1\] \(achievement\) Ran user research sessions with 40 customers \(in resume\)/)
    expect(ctx.text).toContain("[E2] Professional experience · Data Analyst")
    expect(ctx.text).not.toMatch(/Data Analyst.*\(in resume\)/)
    expect(ctx.text).toContain("[S2] SQL")
  })

  it("drops invented ids, uncited recommendations and wrong kinds", () => {
    const { recommendations, dropped } = verify([
      { ...rec, type: "include_entry", cites: ["E2"] },
      { ...rec, type: "include_item", cites: ["I99"] },
      { ...rec, type: "include_item", cites: [] },
      { ...rec, type: "highlight_skill", cites: ["E1"] },
      { ...rec, type: "highlight_skill", cites: ["[S2]"] },
    ])
    expect(recommendations.map((r) => r.type)).toEqual(["include_entry", "highlight_skill"])
    expect(recommendations[0].targets).toEqual([{ kind: "entry", entryId: analyst.id }])
    expect(recommendations[0].requirements).toEqual(["R1"])
    expect(dropped).toBe(3)
  })

  it("rejects rewrites that add numbers the item doesn't have", () => {
    expect(newNumbers("Cut drop-off by 25% in 2024", "Cut checkout drop-off by 18%")).toEqual(["25", "2024"])
    const { recommendations } = verify([
      { ...rec, type: "reword", cites: ["I2"], suggestion: "Cut checkout drop-off by 18% through usability fixes" },
      { ...rec, type: "reword", cites: ["I2"], suggestion: "Cut checkout drop-off by 35%" },
      { ...rec, type: "reword", cites: ["I1", "I2"], suggestion: "Two items at once" },
      // Only the hyphen differs (U+2011), so it isn't a new wording.
      { ...rec, type: "work_in_keyword", cites: ["I2"], keyword: "drop-off", suggestion: "Cut checkout drop\u2011off by 18%" },
    ])
    expect(recommendations).toHaveLength(1)
    expect(recommendations[0].targets[0]).toEqual({ kind: "item", entryId: designer.id, itemId: uuid(12) })
  })

  it("keeps a missing section only when the resume lacks it", () => {
    const { recommendations } = verify([
      { ...rec, type: "missing_section", cites: [], section: "Certifications" },
      { ...rec, type: "missing_section", cites: [], section: "Skills" },
    ])
    expect(recommendations.map((r) => r.section)).toEqual(["Certifications"])
  })
})

describe("ids in the model's prose", () => {
  it("are replaced with the wording they stand for", () => {
    const labels = new Map([
      ["I11", "Led WCAG 2.1 AA audits of 12 public websites"],
      ["B2", "Ran research with 40 customers"],
    ])
    expect(replaceIds("Use your library's [I11] to cover R3.", labels)).toBe(
      "Use your library's “Led WCAG 2.1 AA audits of 12 public websites” to cover R3.",
    )
    expect(replaceIds("B2 shows research; I99 and Figma S3 stay.", labels)).toBe("“Ran research with 40 customers” shows research; I99 and Figma S3 stay.")
  })
})

describe("accepting recommendations", () => {
  const base = { id: "rec-1", requirements: [], keyword: "", suggestion: "", section: "", reason: "" }

  it("adds an entry, an item, a skill and new wording to the resume only", () => {
    let s = resumeWith(designer)
    const recs: Recommendation[] = [
      { ...base, type: "include_item", targets: [{ kind: "item", entryId: analyst.id, itemId: uuid(21) }] },
      { ...base, type: "highlight_skill", targets: [{ kind: "skill", skillId: sql.id }] },
      {
        ...base,
        type: "reword",
        targets: [{ kind: "item", entryId: designer.id, itemId: uuid(11) }],
        suggestion: "Ran research with 40 customers",
      },
    ]
    for (const r of recs) {
      expect(isApplied(s, r)).toBe(false)
      s = applyRecommendation(s, r, library, T)
      expect(isApplied(s, r)).toBe(true)
    }
    const exp = s.sections.find((x) => x.type === "experience")!
    expect(exp.entries.map((e) => e.title)).toEqual(["Product Designer", "Data Analyst"])
    expect(exp.entries[1].blocks.map((b) => b.text)).toEqual(["Built SQL dashboards for the sales team"])
    const reworded = exp.entries[0].blocks[0]
    expect(reworded).toMatchObject({ text: "Ran research with 40 customers", edited: true })
    expect(s.sections.find((x) => x.type === "skills")!.blocks.map((b) => b.text)).toEqual(["SQL"])
    // The library itself is untouched.
    expect(designer.library_items[0].text).toBe("Ran user research sessions with 40 customers")
  })

  it("creates a missing section in the usual order", () => {
    const rec: Recommendation = { ...base, type: "missing_section", targets: [], section: "Certifications" }
    const s = applyRecommendation(resumeWith(designer), rec, library, T)
    expect(s.sections.map((x) => x.type)).toEqual(["experience", "certifications", "skills"])
  })
})

describe("scoring", () => {
  it("weights keywords by relevance and ignores repetition", () => {
    expect(
      keywordAlignment([
        { relevance: "essential", inResume: true },
        { relevance: "preferred", inResume: false },
        { relevance: "supporting", inResume: true },
      ]),
    ).toBe(67)
    expect(keywordAlignment([])).toBeNull()
  })

  it("scales rubric ratings and weights the overall score", () => {
    expect(rubricScore([4, 2, 3])).toBe(75)
    expect(rubricScore([])).toBeNull()
    expect(
      overallScore([
        { category: "requirements_coverage", score: 100 },
        { category: "structure", score: 0 },
        { category: "keyword_alignment", score: null },
      ]),
    ).toBe(75)
  })

  it("counts requirements only from real resume lines and keeps all seven categories", () => {
    const snapshot = resumeWith(designer)
    const resume = resumeContext(snapshot)
    const extraction = normalizeExtraction(
      {
        role: "Designer",
        essential: ["User research", "Accessibility audits"],
        preferred: [],
        responsibilities: [],
        keywords: [{ term: "user research", relevance: "essential" }],
        company: [],
      },
      createMatcher([]),
    )
    const output = fakeCritique(extraction, resume)
    output.requirements.push({ id: "R2", blocks: ["B999"] })
    const result = buildCritique({ output, extraction, snapshot, resume, synonyms: [], versionNo: 2 })
    expect(result.scores).toHaveLength(7)
    expect(result.requirements.map((r) => r.shown)).toEqual([true, false])
    expect(result.scores.find((s) => s.category === "requirements_coverage")!.score).toBe(50)
    expect(result.scores.find((s) => s.category === "keyword_alignment")!.score).toBe(100)
    expect(result.overall).toBeGreaterThan(0)
  })
})

describe("recorded answers", () => {
  it("run through the same checks, which drop the invented citation", () => {
    const jd = "Product Designer\n\nRequirements\n- Experience with user research\n- SQL for analysis\n\nNice to have\n- Figma"
    const extraction = normalizeExtraction(fakeExtraction(jd), createMatcher([]))
    expect(extraction.essential.map((r) => r.text)).toEqual(["Experience with user research", "SQL for analysis"])
    const ctx = libraryContext(library.entries, library.skills, resumeWith(designer))
    const { recommendations, dropped } = verifyRecommendations({
      output: fakeRecommendations(extraction, ctx),
      ids: ctx.ids,
      sources: ctx.sources,
      requirementIds: new Set(extraction.essential.map((r) => r.id)),
      sections: new Set(["experience"]),
    })
    expect(dropped).toBe(1)
    expect(recommendations.map((r) => r.type)).toContain("highlight_skill")
    expect(recommendations.map((r) => r.type)).toContain("reword")
  })
})

describe("quota", () => {
  it("uses the Pacific date", () => {
    expect(pacificDay(new Date("2026-03-01T07:30:00Z"))).toBe("2026-02-28")
    expect(pacificDay(new Date("2026-03-01T08:30:00Z"))).toBe("2026-03-01")
  })

  it("tells a daily limit from a per-minute one", () => {
    const gemini = (quotaId: string, delay = "7s") =>
      JSON.stringify({
        error: {
          code: 429,
          details: [
            { "@type": "type.googleapis.com/google.rpc.QuotaFailure", violations: [{ quotaId }] },
            { "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: delay },
          ],
        },
      })
    expect(readRateLimit({ statusCode: 429, responseBody: gemini("GenerateRequestsPerDayPerProjectPerModel-FreeTier") })).toEqual({ scope: "day" })
    expect(readRateLimit({ statusCode: 429, responseBody: gemini("GenerateRequestsPerMinutePerProjectPerModel-FreeTier") })).toEqual({
      scope: "minute",
      retryAfterMs: 7000,
    })
    expect(
      readRateLimit({ statusCode: 429, message: "Rate limit reached for model on tokens per day (TPD): Limit 200000. Please try again in 12m3s." }),
    ).toEqual({ scope: "day" })
    expect(readRateLimit({ statusCode: 429, message: "on tokens per minute (TPM). Please try again in 2.5s." })).toEqual({
      scope: "minute",
      retryAfterMs: 2500,
    })
    expect(readRateLimit({ statusCode: 500 })).toBeNull()
  })

  it("switches to Groq at the limit or on a daily 429, and warns at 80%", () => {
    expect(quotaState([{ provider: "gemini", calls: 16, tokens: 0, exhausted_at: null }], 20)).toMatchObject({
      next: "gemini",
      gemini: { warn: true, exhausted: false },
    })
    expect(quotaState([{ provider: "gemini", calls: 20, tokens: 0, exhausted_at: null }], 20).next).toBe("groq")
    expect(quotaState([{ provider: "gemini", calls: 3, tokens: 0, exhausted_at: T }], 20).next).toBe("groq")
    expect(
      quotaState(
        [
          { provider: "gemini", calls: 3, tokens: 0, exhausted_at: T },
          { provider: "groq", calls: 9, tokens: 0, exhausted_at: T },
        ],
        20,
      ).next,
    ).toBeNull()
  })
})

describe("library fingerprint", () => {
  it("changes when an item changes", () => {
    const before = libraryFingerprint([designer], [figma])
    const edited = { ...designer, library_items: [{ ...designer.library_items[0], updated_at: "2026-02-01T00:00:00Z" }] }
    expect(libraryFingerprint([edited], [figma])).not.toBe(before)
    expect(libraryFingerprint([designer], [figma])).toBe(before)
  })
})
