import { describe, expect, it } from "vitest"

import { compareJobs, filtersToParams, groupJobs, matchesSearch, parseFilters } from "./filters"
import type { Job } from "./types"

function job(overrides: Partial<Job>): Job {
  return {
    id: crypto.randomUUID(),
    user_id: "u",
    title: "Designer",
    company: "Acme",
    description: null,
    posting_url: null,
    status: "interested",
    position: 0,
    location: null,
    salary_range: null,
    employment_type: null,
    date_posted: null,
    date_discovered: null,
    deadline: null,
    date_applied: null,
    created_at: "2026-11-01T00:00:00Z",
    updated_at: "2026-11-01T00:00:00Z",
    ...overrides,
  }
}

describe("parseFilters / filtersToParams", () => {
  it("reads valid values and ignores junk", () => {
    expect(parseFilters(new URLSearchParams("q=%20ux%20&status=applied&sort=added"))).toEqual({
      q: "ux",
      status: "applied",
      sort: "added",
    })
    expect(parseFilters(new URLSearchParams("status=hired&sort=random"))).toEqual({
      q: "",
      status: null,
      sort: "manual",
    })
  })

  it("leaves defaults out of the URL and keeps unrelated keys", () => {
    const params = filtersToParams({ q: "", status: null, sort: "manual" }, new URLSearchParams("job=1&q=x"))
    expect(params.toString()).toBe("job=1")
  })

  it("round-trips", () => {
    const f = { q: "research", status: "interview" as const, sort: "applied" as const }
    expect(parseFilters(filtersToParams(f))).toEqual(f)
  })
})

describe("matchesSearch", () => {
  it("matches title or company, ignoring case and accents", () => {
    const j = job({ title: "Senior UX Designer", company: "Société Générale" })
    expect(matchesSearch(j, "ux")).toBe(true)
    expect(matchesSearch(j, "societe")).toBe(true)
    expect(matchesSearch(j, "engineer")).toBe(false)
    expect(matchesSearch(j, "")).toBe(true)
  })
})

describe("compareJobs", () => {
  it("sorts by applied date, newest first, undated last", () => {
    const a = job({ title: "a", date_applied: "2026-11-02" })
    const b = job({ title: "b", date_applied: null })
    const c = job({ title: "c", date_applied: "2026-11-05" })
    expect([a, b, c].sort(compareJobs("applied")).map((j) => j.title)).toEqual(["c", "a", "b"])
  })

  it("sorts manual by position", () => {
    const a = job({ title: "a", position: 2 })
    const b = job({ title: "b", position: 1 })
    expect([a, b].sort(compareJobs("manual")).map((j) => j.title)).toEqual(["b", "a"])
  })
})

describe("groupJobs", () => {
  it("groups by status after filtering", () => {
    const jobs = [
      job({ title: "UX Lead", status: "applied" }),
      job({ title: "Data Analyst", status: "applied" }),
      job({ title: "UX Researcher", status: "offered" }),
    ]
    const groups = groupJobs(jobs, { q: "ux", status: null, sort: "manual" })
    expect(groups.applied.map((j) => j.title)).toEqual(["UX Lead"])
    expect(groups.offered).toHaveLength(1)
    expect(groups.interested).toHaveLength(0)
  })
})
