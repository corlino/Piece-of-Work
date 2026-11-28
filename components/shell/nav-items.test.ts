import { describe, expect, it } from "vitest"

import { isActive, navGroups } from "./nav-items"

describe("isActive", () => {
  it("matches the route itself and its children", () => {
    expect(isActive("/jobs", "/jobs")).toBe(true)
    expect(isActive("/jobs/123", "/jobs")).toBe(true)
  })

  it("does not match a route that only shares a prefix", () => {
    expect(isActive("/jobsearch", "/jobs")).toBe(false)
    expect(isActive("/library", "/jobs")).toBe(false)
  })
})

describe("navGroups", () => {
  it("lists the Phase 1 modules and marks Better Letter as coming soon", () => {
    expect(navGroups.map((g) => g.label)).toEqual(["Job Watch", "Resume Soup", "Better Letter"])
    const letters = navGroups.find((g) => g.label === "Better Letter")!
    expect(letters.items.every((i) => i.comingSoon)).toBe(true)
  })
})
