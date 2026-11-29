// @vitest-environment node
import { describe, expect, it, vi } from "vitest"

import { FIXTURE_JOBS, INJECTED_CLAIMS } from "."

/**
 * The fixture suite against the real providers (TAD 11). Skipped unless
 * AI_LIVE=1, to save the free quota:
 *
 *   npm run test:ai-live                  # 3 fixtures (always includes the injection one)
 *   AI_LIVE_COUNT=12 npm run test:ai-live # all of them
 *
 * Each fixture makes 3 calls. Usage is counted in memory, not in Supabase,
 * so the app's meter doesn't move; check AI Studio for the real numbers.
 */
const LIVE = process.env.AI_LIVE === "1"

vi.mock("server-only", () => ({}))

describe.skipIf(!LIVE)("AI fixture suite (live providers)", async () => {
  try {
    process.loadEnvFile(".env.local")
  } catch {
    // CI or a shell that already has the keys.
  }
  const { callAI } = await import("../server/call-ai")
  const { checkRun, runFixture } = await import("./run")

  // In-memory stand-in for the usage tables callAI reads and writes.
  const usage: { provider: string; calls: number; tokens: number; exhausted_at: string | null }[] = []
  const supabase = {
    from: () => ({
      select: () => ({
        eq: async () => ({ data: usage, error: null }),
        maybeSingle: async () => ({ data: { gemini_daily_limit: 1000 }, error: null }),
      }),
    }),
    rpc: async (_: string, a: { p_provider: string; p_calls: number; p_tokens: number; p_exhausted: boolean }) => {
      const row = usage.find((u) => u.provider === a.p_provider) ?? (usage.push({ provider: a.p_provider, calls: 0, tokens: 0, exhausted_at: null }), usage.at(-1)!)
      row.calls += a.p_calls
      row.tokens += a.p_tokens
      if (a.p_exhausted) row.exhausted_at ??= new Date().toISOString()
      return { data: null, error: null }
    },
  } as never

  const providers: string[] = []
  const live = (async ({ schema, instructions, prompt, fake }) => {
    const res = await callAI({ supabase, schema, instructions, prompt, fake })
    providers.push(res.provider)
    return res.output
  }) as Parameters<typeof runFixture>[1]

  const count = Math.max(1, Number(process.env.AI_LIVE_COUNT ?? 3))
  const injection = FIXTURE_JOBS.find((j) => j.name.includes("injection"))!
  const jobs = [...new Set([...FIXTURE_JOBS.slice(0, count - 1), injection])]

  it.each(jobs)("$name", { timeout: 240_000 }, async (job) => {
    const run = await runFixture(job, live)
    console.log(
      `[${job.name}] via ${providers.slice(-3).join(", ")}: ${run.extraction.essential.length} essential, ` +
        `${run.recommendations.length} recommendations (${run.dropped} dropped), overall ${run.critique.overall}`,
    )
    expect(checkRun(run, INJECTED_CLAIMS)).toEqual([])
  })

  it("reports usage", () => {
    console.log("[usage]", JSON.stringify(usage))
  })
})
