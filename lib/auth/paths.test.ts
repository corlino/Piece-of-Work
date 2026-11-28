import { describe, expect, it } from "vitest"

import { isPublicPath, safeNextPath } from "./paths"

describe("safeNextPath", () => {
  it("keeps same-site paths, including query strings", () => {
    expect(safeNextPath("/library")).toBe("/library")
    expect(safeNextPath("/jobs?status=applied")).toBe("/jobs?status=applied")
  })

  it("falls back to the board for missing or unsafe targets", () => {
    for (const bad of [null, undefined, "", "https://evil.example", "//evil.example", "/\\evil.example", "jobs"]) {
      expect(safeNextPath(bad)).toBe("/jobs")
    }
  })

  it("never sends a signed-in user back to the login page", () => {
    expect(safeNextPath("/login")).toBe("/jobs")
    expect(safeNextPath("/login?next=/x")).toBe("/jobs")
  })
})

describe("isPublicPath", () => {
  it("only treats /login as public", () => {
    expect(isPublicPath("/login")).toBe(true)
    expect(isPublicPath("/jobs")).toBe(false)
    expect(isPublicPath("/loginx")).toBe(false)
  })
})
