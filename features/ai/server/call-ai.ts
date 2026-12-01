import "server-only"

import { createGoogle } from "@ai-sdk/google"
import { createGroq } from "@ai-sdk/groq"
import type { SupabaseClient } from "@supabase/supabase-js"
import { APICallError, generateText, NoObjectGeneratedError, Output, type LanguageModel } from "ai"
import type { z } from "zod"

import type { Database } from "@/lib/supabase/database.types"

import { pacificDay, quotaState, readRateLimit, type QuotaState } from "../lib/quota"
import type { Provider } from "../lib/schemas"

/**
 * Every AI call goes through here (TAD 6.5): Gemini first unless it is used
 * up for today, Groq when it is. Usage is counted per Pacific day for the
 * meter. Keys and model ids come from server-only environment variables.
 */

export type AIErrorCode = "not_configured" | "exhausted" | "invalid_output" | "failed"

export class AIError extends Error {
  constructor(
    readonly code: AIErrorCode,
    message: string,
  ) {
    super(message)
  }
}

export const AI_ERROR_MESSAGE: Record<AIErrorCode, string> = {
  not_configured: "AI isn't set up yet: add a Gemini or Groq API key on the server.",
  exhausted: "Both free AI limits are used up for today. AI features return at 12:00 a.m. PT.",
  invalid_output: "The AI's answer didn't come back in the expected shape. Try again.",
  failed: "The AI service didn't respond. Try again in a minute.",
}

type Supabase = SupabaseClient<Database>

export type AICallResult<T> = {
  output: T
  provider: Provider
  model: string
  /** Gemini ran out during this call and Groq answered instead. */
  switched: boolean
}

const DEFAULT_MODEL: Record<Provider, string> = { gemini: "gemini-flash-lite-latest", groq: "openai/gpt-oss-120b" }

export function modelId(provider: Provider): string {
  return (provider === "gemini" ? process.env.GEMINI_MODEL : process.env.GROQ_MODEL)?.trim() || DEFAULT_MODEL[provider]
}

function apiKey(provider: Provider): string | undefined {
  return (provider === "gemini" ? process.env.GEMINI_API_KEY : process.env.GROQ_API_KEY)?.trim() || undefined
}

/**
 * Recorded answers instead of real calls, for end-to-end tests (TAD 11).
 * Only when AI_PROVIDER=fake, and never on Vercel (which always sets VERCEL).
 */
export function usingFakeAI(): boolean {
  return process.env.AI_PROVIDER === "fake" && !process.env.VERCEL
}

/**
 * Short thinking keeps answers within the timeout. The default is Flash Lite:
 * on the free tier the full Flash models were often overloaded (no answer in
 * 60 seconds for a one-word reply) while Lite answered in about a second.
 */
const PROVIDER_OPTIONS = {
  gemini: { google: { thinkingConfig: { thinkingLevel: "low" } } },
  groq: { groq: { structuredOutputs: true, reasoningEffort: "low" } },
} as const

/** After this, the next provider is tried, so a slow provider can't hold the page for minutes. */
const CALL_TIMEOUT_MS = 45_000

export function configuredProviders(): Provider[] {
  if (usingFakeAI()) return ["gemini", "groq"]
  return (["gemini", "groq"] as const).filter((p) => apiKey(p))
}

function languageModel(provider: Provider): LanguageModel {
  const key = apiKey(provider)!
  return provider === "gemini" ? createGoogle({ apiKey: key })(modelId(provider)) : createGroq({ apiKey: key })(modelId(provider))
}

export async function loadQuota(supabase: Supabase): Promise<QuotaState> {
  const [{ data: usage }, { data: settings }] = await Promise.all([
    supabase.from("ai_usage").select("provider, calls, tokens, exhausted_at").eq("day", pacificDay()),
    supabase.from("settings").select("gemini_daily_limit").maybeSingle(),
  ])
  return quotaState(usage ?? [], settings?.gemini_daily_limit ?? 20)
}

async function record(supabase: Supabase, provider: Provider, tokens: number, exhausted = false, calls = 1) {
  await supabase.rpc("record_ai_usage", {
    p_day: pacificDay(),
    p_provider: provider,
    p_calls: calls,
    p_tokens: Math.max(0, Math.round(tokens)),
    p_exhausted: exhausted,
  })
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export type CallAIOptions<T> = {
  supabase: Supabase
  schema: z.ZodType<T>
  instructions: string
  prompt: string
  /** The recorded answer used when AI_PROVIDER=fake. */
  fake: () => T
  /** For tests: replaces the real provider models. */
  models?: Partial<Record<Provider, LanguageModel>>
  /** 0.2 by default, for consistent analysis; writing tasks use a little more. */
  temperature?: number
}

export async function callAI<T>({ supabase, schema, instructions, prompt, fake, models, temperature = 0.2 }: CallAIOptions<T>): Promise<AICallResult<T>> {
  if (!models && usingFakeAI()) {
    // Test runs share the dev database, so they leave the real meter alone.
    return { output: fake(), provider: "gemini", model: "recorded-fixture", switched: false }
  }

  const available = models ? (Object.keys(models) as Provider[]) : configuredProviders()
  if (available.length === 0) throw new AIError("not_configured", AI_ERROR_MESSAGE.not_configured)

  const quota = await loadQuota(supabase)
  const order = (["gemini", "groq"] as const).filter((p) => available.includes(p) && !quota[p].exhausted)
  if (order.length === 0) throw new AIError("exhausted", AI_ERROR_MESSAGE.exhausted)

  let switched = false
  let lastError: AIErrorCode = "failed"

  for (const provider of order) {
    const model = models?.[provider] ?? languageModel(provider)
    let waitedForMinute = false
    let retriedShape = false

    for (;;) {
      try {
        const result = await generateText({
          model,
          output: Output.object({ schema }),
          instructions,
          prompt,
          temperature,
          maxRetries: 0,
          abortSignal: AbortSignal.timeout(CALL_TIMEOUT_MS),
          providerOptions: PROVIDER_OPTIONS[provider],
        })
        const output = result.output
        await record(supabase, provider, result.usage.totalTokens ?? 0)
        return { output, provider, model: modelId(provider), switched }
      } catch (error) {
        if (NoObjectGeneratedError.isInstance(error)) {
          // A call was made and counts against the quota.
          await record(supabase, provider, error.usage?.totalTokens ?? 0)
          lastError = "invalid_output"
          if (!retriedShape) {
            retriedShape = true
            continue
          }
          break
        }
        if (APICallError.isInstance(error)) {
          const limit = readRateLimit(error)
          if (limit?.scope === "day") {
            await record(supabase, provider, 0, true, 0)
            if (provider === "gemini") switched = true
            lastError = "exhausted"
            break
          }
          if (limit?.scope === "minute" && !waitedForMinute && limit.retryAfterMs <= 20_000) {
            waitedForMinute = true
            await sleep(limit.retryAfterMs)
            continue
          }
        }
        console.error(`[ai] ${provider} call failed`, error instanceof Error ? error.message : error)
        // A timed-out or overloaded request may still count against the provider's quota.
        await record(supabase, provider, 0)
        lastError = "failed"
        break
      }
    }
  }

  // Every provider we could use ran out, failed, or answered in the wrong shape.
  throw new AIError(lastError, AI_ERROR_MESSAGE[lastError])
}
