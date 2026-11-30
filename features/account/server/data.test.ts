// @vitest-environment node
import { describe, expect, it, vi } from "vitest"

import { DELETE_ORDER, EXPORT_TABLES, exportFileName, parseDeleteRequest } from "../lib/tables"

vi.mock("server-only", () => ({}))

const { deleteAllData, exportAll, PAGE_SIZE } = await import("./data")

/** Just enough of the Supabase query builder for exportAll and deleteAllData. */
function fakeSupabase(rows: Record<string, unknown[]>, { failDelete }: { failDelete?: string } = {}) {
  const calls: string[] = []
  const from = (table: string) => {
    const query = {
      order: () => query,
      range: async (start: number, end: number) => {
        calls.push(`read ${table} ${start}-${end}`)
        return { data: (rows[table] ?? []).slice(start, end + 1), error: null }
      },
      eq: async (column: string, value: string) => {
        calls.push(`delete ${table} ${column}=${value}`)
        if (table === failDelete) return { error: { message: "permission denied" } }
        rows[table] = []
        return { error: null }
      },
    }
    return {
      select: (_: string, opts?: { head?: boolean }) =>
        opts?.head ? Promise.resolve({ count: (rows[table] ?? []).length, error: null }) : query,
      delete: () => query,
    }
  }
  return { client: { from } as never, calls }
}

describe("export", () => {
  it("includes every table, reading large ones in pages", async () => {
    const jobs = Array.from({ length: PAGE_SIZE + 5 }, (_, i) => ({ id: `job-${i}` }))
    const db = fakeSupabase({ jobs, skills: [{ id: "s1", name: "Figma" }] })
    const result = await exportAll(db.client, new Date("2026-11-30T08:00:00Z"))

    expect(result.format).toBe("piece-of-work-export")
    expect(Object.keys(result.tables)).toEqual([...EXPORT_TABLES])
    expect(result.tables.jobs).toHaveLength(PAGE_SIZE + 5)
    expect(result.counts).toMatchObject({ jobs: PAGE_SIZE + 5, skills: 1, profiles: 0 })
    expect(db.calls.filter((c) => c.startsWith("read jobs"))).toEqual([`read jobs 0-${PAGE_SIZE - 1}`, `read jobs ${PAGE_SIZE}-${2 * PAGE_SIZE - 1}`])
    expect(exportFileName(new Date("2026-11-30T08:00:00Z"))).toBe("piece-of-work-export-2026-11-30.json")
  })
})

describe("delete all data", () => {
  it("deletes only the user's rows, children first, then checks nothing is left", async () => {
    const db = fakeSupabase({ jobs: [{ id: "j" }], job_events: [], resumes: [{ id: "r" }], profiles: [{ user_id: "u1" }] })
    await deleteAllData(db.client, "u1")
    const deletes = db.calls.filter((c) => c.startsWith("delete"))
    expect(deletes).toEqual(DELETE_ORDER.map((t) => `delete ${t} user_id=u1`))
    expect(deletes.indexOf("delete resume_versions user_id=u1")).toBeLessThan(deletes.indexOf("delete resumes user_id=u1"))
  })

  it("stops and reports when a table can't be deleted", async () => {
    const db = fakeSupabase({ jobs: [{ id: "j" }] }, { failDelete: "jobs" })
    await expect(deleteAllData(db.client, "u1")).rejects.toThrow("Couldn't delete jobs")
  })

  it("fails if any rows survive", async () => {
    // job_events isn't deleted directly (it goes with its job); a leftover row is caught.
    const db = fakeSupabase({ job_events: [{ id: "e" }] })
    await expect(deleteAllData(db.client, "u1")).rejects.toThrow("1 rows were left in job_events")
  })
})

describe("delete request", () => {
  it("needs the typed confirmation", () => {
    expect(parseDeleteRequest({ confirm: "DELETE" })).toEqual({ account: false })
    expect(parseDeleteRequest({ confirm: "DELETE", account: true })).toEqual({ account: true })
    for (const body of [null, {}, { confirm: "delete" }, { confirm: "yes" }, { account: true }, "DELETE"]) {
      expect(parseDeleteRequest(body)).toBeNull()
    }
  })
})
