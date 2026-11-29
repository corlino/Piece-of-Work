// @vitest-environment node
import { APICallError } from "ai"
import { MockLanguageModelV4 } from "ai/test"
import { describe, expect, it, vi } from "vitest"
import { z } from "zod"

vi.mock("server-only", () => ({}))

const { callAI, AIError } = await import("./call-ai")

type Usage = { provider: "gemini" | "groq"; calls: number; tokens: number; exhausted_at: string | null }

/** Just enough of the Supabase client for callAI: the meter reads and record_ai_usage. */
function fakeSupabase(usage: Usage[] = [], limit = 20) {
  const rpc = vi.fn(async (_name: string, args: { p_provider: "gemini" | "groq"; p_calls: number; p_tokens: number; p_exhausted: boolean }) => {
    const row = usage.find((u) => u.provider === args.p_provider)
    if (row) {
      row.calls += args.p_calls
      row.tokens += args.p_tokens
      if (args.p_exhausted) row.exhausted_at ??= new Date().toISOString()
    } else {
      usage.push({ provider: args.p_provider, calls: args.p_calls, tokens: args.p_tokens, exhausted_at: args.p_exhausted ? "now" : null })
    }
    return { data: null, error: null }
  })
  const from = (table: string) => ({
    select: () => ({
      eq: async () => ({ data: usage, error: null }),
      maybeSingle: async () => ({ data: table === "settings" ? { gemini_daily_limit: limit } : null, error: null }),
    }),
  })
  return { client: { from, rpc } as never, rpc, usage }
}

const answer = (text: string) => ({
  content: [{ type: "text" as const, text }],
  finishReason: { unified: "stop" as const, raw: undefined },
  usage: {
    inputTokens: { total: 100, noCache: 100, cacheRead: undefined, cacheWrite: undefined },
    outputTokens: { total: 50, text: 50, reasoning: undefined },
  },
  warnings: [],
})

const rateLimited = (body: string) =>
  new APICallError({ message: "Too Many Requests", url: "https://example.test", requestBodyValues: {}, statusCode: 429, responseBody: body })

const schema = z.object({ ok: z.boolean() })
const base = { schema, instructions: "Test", prompt: "Test", fake: () => ({ ok: false }) }

describe("callAI", () => {
  it("uses Gemini and counts the call", async () => {
    const db = fakeSupabase()
    const gemini = new MockLanguageModelV4({ doGenerate: async () => answer('{"ok":true}') })
    const result = await callAI({ ...base, supabase: db.client, models: { gemini, groq: new MockLanguageModelV4() } })
    expect(result).toMatchObject({ output: { ok: true }, provider: "gemini", switched: false })
    expect(db.usage).toEqual([{ provider: "gemini", calls: 1, tokens: 150, exhausted_at: null }])
  })

  it("hands the same request to Groq when Gemini's daily quota runs out", async () => {
    const db = fakeSupabase()
    const gemini = new MockLanguageModelV4({
      doGenerate: async () => {
        throw rateLimited('{"error":{"details":[{"violations":[{"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier"}]}]}}')
      },
    })
    const groq = new MockLanguageModelV4({ doGenerate: async () => answer('{"ok":true}') })
    const result = await callAI({ ...base, supabase: db.client, models: { gemini, groq } })
    expect(result).toMatchObject({ provider: "groq", switched: true })
    expect(db.usage.find((u) => u.provider === "gemini")!.exhausted_at).not.toBeNull()
    expect(groq.doGenerateCalls).toHaveLength(1)
  })

  it("skips Gemini once it is used up for today", async () => {
    const db = fakeSupabase([{ provider: "gemini", calls: 20, tokens: 0, exhausted_at: null }])
    const gemini = new MockLanguageModelV4({ doGenerate: async () => answer('{"ok":true}') })
    const groq = new MockLanguageModelV4({ doGenerate: async () => answer('{"ok":true}') })
    const result = await callAI({ ...base, supabase: db.client, models: { gemini, groq } })
    expect(result.provider).toBe("groq")
    expect(gemini.doGenerateCalls).toHaveLength(0)
  })

  it("waits out a per-minute limit and retries Gemini once", async () => {
    const db = fakeSupabase()
    let calls = 0
    const gemini = new MockLanguageModelV4({
      doGenerate: async () => {
        calls++
        if (calls === 1) throw rateLimited('{"error":{"details":[{"retryDelay":"0.01s"}]}}')
        return answer('{"ok":true}')
      },
    })
    const result = await callAI({ ...base, supabase: db.client, models: { gemini, groq: new MockLanguageModelV4() } })
    expect(result.provider).toBe("gemini")
    expect(calls).toBe(2)
  })

  it("retries a malformed answer once, then reports it", async () => {
    const db = fakeSupabase()
    const gemini = new MockLanguageModelV4({ doGenerate: async () => answer("not json") })
    await expect(callAI({ ...base, supabase: db.client, models: { gemini } })).rejects.toMatchObject({ code: "invalid_output" })
    expect(gemini.doGenerateCalls).toHaveLength(2)
    expect(db.usage[0].calls).toBe(2)
  })

  it("counts a timed-out Gemini call and lets Groq answer", async () => {
    const db = fakeSupabase()
    const gemini = new MockLanguageModelV4({
      doGenerate: async () => {
        throw new DOMException("The operation was aborted due to timeout", "TimeoutError")
      },
    })
    const groq = new MockLanguageModelV4({ doGenerate: async () => answer('{"ok":true}') })
    const result = await callAI({ ...base, supabase: db.client, models: { gemini, groq } })
    expect(result.provider).toBe("groq")
    expect(db.usage.find((u) => u.provider === "gemini")).toMatchObject({ calls: 1, exhausted_at: null })
  })

  it("says so when both free limits are used up", async () => {
    const db = fakeSupabase([
      { provider: "gemini", calls: 2, tokens: 0, exhausted_at: "x" },
      { provider: "groq", calls: 2, tokens: 0, exhausted_at: "x" },
    ])
    const error = await callAI({ ...base, supabase: db.client, models: { gemini: new MockLanguageModelV4(), groq: new MockLanguageModelV4() } }).catch((e) => e)
    expect(error).toBeInstanceOf(AIError)
    expect(error.code).toBe("exhausted")
  })
})
