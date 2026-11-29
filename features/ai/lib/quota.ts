/**
 * Free-tier quota rules (TAD 6.5 to 6.7). Pure, so the server and the
 * meter in the browser agree, and the 429 parsing can be tested without
 * calling a provider.
 */

export const QUOTA_TIME_ZONE = "America/Vancouver"

/** The Pacific date the daily quotas count against, as YYYY-MM-DD. */
export function pacificDay(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: QUOTA_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now)
}

export type RateLimit = { scope: "minute"; retryAfterMs: number } | { scope: "day" }

type ErrorLike = { statusCode?: number; responseBody?: string; responseHeaders?: Record<string, string>; message?: string }

function seconds(value: string | undefined): number | null {
  if (!value) return null
  const m = /^(\d+(?:\.\d+)?)s?$/.exec(value.trim())
  return m ? Number(m[1]) : null
}

/**
 * Read a provider's 429. Gemini names the quota it hit (a quotaId containing
 * PerDay is the daily one); Groq says "per day (TPD)" or "(RPD)" in its
 * message. Anything else is treated as a short per-minute limit.
 */
export function readRateLimit(error: ErrorLike): RateLimit | null {
  if (error.statusCode !== 429) return null
  const body = `${error.responseBody ?? ""} ${error.message ?? ""}`
  if (/PerDay|per day|\(RPD\)|\(TPD\)|daily/i.test(body)) return { scope: "day" }
  const retryInfo = /"retryDelay"\s*:\s*"([\d.]+)s"/.exec(body)?.[1]
  const tryAgain = /try again in ([\d.]+)s/i.exec(body)?.[1]
  const header = error.responseHeaders?.["retry-after"] ?? error.responseHeaders?.["Retry-After"]
  const wait = seconds(retryInfo) ?? seconds(tryAgain) ?? seconds(header) ?? 5
  return { scope: "minute", retryAfterMs: Math.ceil(wait * 1000) }
}

export type UsageRow = { provider: "gemini" | "groq"; calls: number; tokens: number; exhausted_at: string | null }

export type QuotaState = {
  gemini: { calls: number; limit: number; exhausted: boolean; warn: boolean }
  groq: { calls: number; tokens: number; exhausted: boolean }
  /** Which provider the next call goes to, or null when both are used up. */
  next: "gemini" | "groq" | null
}

export function quotaState(rows: UsageRow[], geminiLimit: number): QuotaState {
  const g = rows.find((r) => r.provider === "gemini")
  const q = rows.find((r) => r.provider === "groq")
  const geminiCalls = g?.calls ?? 0
  const geminiOut = Boolean(g?.exhausted_at) || geminiCalls >= geminiLimit
  const groqOut = Boolean(q?.exhausted_at)
  return {
    gemini: { calls: geminiCalls, limit: geminiLimit, exhausted: geminiOut, warn: !geminiOut && geminiCalls >= Math.ceil(geminiLimit * 0.8) },
    groq: { calls: q?.calls ?? 0, tokens: q?.tokens ?? 0, exhausted: groqOut },
    next: !geminiOut ? "gemini" : !groqOut ? "groq" : null,
  }
}

export const PROVIDER_LABEL = { gemini: "Gemini", groq: "Groq" } as const
