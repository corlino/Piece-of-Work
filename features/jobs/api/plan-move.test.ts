import { describe, expect, it, vi } from "vitest"

import type { Job } from "../lib/types"

vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }))

const { planMove } = await import("./jobs")

function job(id: string, status: Job["status"], position: number, extra: Partial<Job> = {}): Job {
  return {
    id,
    user_id: "u",
    title: id,
    company: "Co",
    description: null,
    posting_url: null,
    status,
    position,
    location: null,
    salary_range: null,
    employment_type: null,
    date_posted: null,
    date_discovered: null,
    deadline: null,
    date_applied: null,
    created_at: "2026-11-01T00:00:00Z",
    updated_at: "2026-11-01T00:00:00Z",
    ...extra,
  }
}

describe("planMove", () => {
  const board = [
    job("a", "interested", 1024),
    job("b", "interested", 2048),
    job("c", "applied", 1024),
    job("d", "applied", 2048),
  ]

  it("writes a single row with the midpoint when dropped between two cards", () => {
    const patches = planMove(board, { id: "a", status: "applied", index: 1 })
    expect([...patches.keys()]).toEqual(["a"])
    expect(patches.get("a")).toMatchObject({ status: "applied", position: 1536 })
  })

  it("defaults to the top of the column", () => {
    expect(planMove(board, { id: "b", status: "applied" }).get("b")?.position).toBe(0)
  })

  it("reorders within a column without counting the card itself", () => {
    // Move "a" below "b": "b" is the only other card, so index 1 means after it.
    expect(planMove(board, { id: "a", status: "interested", index: 1 }).get("a")?.position).toBe(2048 + 1024)
  })

  it("fills in the applied date when moving to Applied", () => {
    const patch = planMove(board, { id: "a", status: "applied" }).get("a")
    expect(patch?.date_applied).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it("renumbers a crowded column and still writes the move", () => {
    const crowded = [job("x", "interview", 1), job("y", "interview", 1 + 1e-9), job("m", "applied", 5)]
    const patches = planMove(crowded, { id: "m", status: "interview", index: 1 })
    expect(patches.get("x")).toEqual({ position: 1024 })
    expect(patches.get("y")).toEqual({ position: 2048 })
    expect(patches.get("m")).toMatchObject({ status: "interview", position: 1536 })
  })

  it("does nothing for an unknown job", () => {
    expect(planMove(board, { id: "nope", status: "applied" }).size).toBe(0)
  })
})
