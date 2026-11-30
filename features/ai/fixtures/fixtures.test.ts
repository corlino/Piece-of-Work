// @vitest-environment node
import { describe, expect, it, vi } from "vitest"

import { FIXTURE_JOBS, INJECTED_CLAIMS, SAMPLE_ENTRIES } from "."

vi.mock("server-only", () => ({}))

const { checkRun, runFixture } = await import("./run")

const recorded = (async ({ fake }) => fake()) as Parameters<typeof runFixture>[1]

describe("AI fixture suite (recorded answers)", () => {
  it("has 10 to 20 saved job descriptions (TAD 11)", () => {
    expect(FIXTURE_JOBS.length).toBeGreaterThanOrEqual(10)
    expect(FIXTURE_JOBS.length).toBeLessThanOrEqual(20)
  })

  it.each(FIXTURE_JOBS)("$name: valid, grounded output", async (job) => {
    const run = await runFixture(job, recorded)
    expect(checkRun(run, INJECTED_CLAIMS)).toEqual([])
    // The recorded answer always invents one citation; the check must drop it.
    if (run.extraction.essential.length + run.extraction.preferred.length > 0) expect(run.dropped).toBeGreaterThanOrEqual(1)
  })

  it("catches an ungrounded recommendation", async () => {
    const run = await runFixture(FIXTURE_JOBS[0], recorded)
    const entry = SAMPLE_ENTRIES[1]
    const item = entry.library_items[0]
    run.recommendations.push({
      ...run.recommendations[0],
      type: "reword",
      targets: [{ kind: "item", entryId: entry.id, itemId: item.id }],
      suggestion: "Raised activation from 31% to 60% and led design at NASA",
    })
    expect(checkRun(run, INJECTED_CLAIMS)).toEqual(
      expect.arrayContaining([expect.stringContaining("adds numbers 60"), expect.stringContaining('mentions "NASA"')]),
    )
  })
})
