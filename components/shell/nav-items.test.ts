import { describe, expect, it } from "vitest"

import { features, isActive } from "./nav-items"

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

describe("features", () => {
  it("lists the four features and marks Better Letter as coming soon", () => {
    expect(features.map((f) => f.label)).toEqual(["Job Watch", "Panopticon", "Resume Soup", "Better Letter"])
    expect(features.filter((f) => f.comingSoon).map((f) => f.label)).toEqual(["Better Letter"])
  })
})
