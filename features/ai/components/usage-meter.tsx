"use client"

import { InfoIcon, RefreshCwIcon } from "lucide-react"

import type { QuotaState } from "../lib/quota"

/** "Gemini: 14 of 20 today · resets 12:00 a.m. PT" (TAD 6.7, style guide 9.5). */
export function UsageMeter({ quota }: { quota: QuotaState }) {
  const { calls, limit, exhausted, warn } = quota.gemini
  const used = Math.min(calls, limit)
  const left = Math.max(0, limit - calls)
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm font-bold">
        <span id="gemini-meter-label">
          Gemini: {exhausted && calls < limit ? "used up" : `${used} of ${limit}`} today
        </span>
        <span className="text-xs font-semibold text-pow-dark-grey">resets 12:00 a.m. PT</span>
      </div>
      <div
        role="meter"
        aria-labelledby="gemini-meter-label"
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={exhausted ? limit : used}
        className="h-3 border-2 border-pow-black bg-pow-white"
      >
        <div className="h-full bg-pow-red" style={{ width: `${exhausted ? 100 : (used / limit) * 100}%` }} />
      </div>
      {warn && (
        <p className="flex items-start gap-2 text-xs font-bold">
          <span aria-hidden className="mt-0.5 inline-block size-2.5 shrink-0 bg-pow-red" />
          {left === 1 ? "1 Gemini request" : `${left} Gemini requests`} left today. Groq takes over after that.
        </p>
      )}
      {quota.groq.calls > 0 && (
        <p className="text-xs font-semibold text-pow-dark-grey">
          Groq: {quota.groq.calls} {quota.groq.calls === 1 ? "request" : "requests"} today
        </p>
      )}
    </div>
  )
}

/** The banner that stays up while Groq is standing in, or when AI is unavailable. */
export function QuotaBanner({ quota, configured }: { quota: QuotaState | undefined; configured: boolean | undefined }) {
  let message: string | null = null
  if (configured === false) message = "AI isn't set up yet. Add a Gemini or Groq API key to the server's environment variables."
  else if (quota && !quota.next) message = "Both free AI limits are used up for today. AI features return at 12:00 a.m. PT. Everything else keeps working."
  else if (quota?.gemini.exhausted) message = "Gemini's free daily limit is used up. Groq will handle AI requests until midnight Pacific time."
  if (!message) return null
  return (
    <div role="status" className="flex items-start gap-3 bg-pow-black p-4 text-sm font-bold text-pow-white">
      {quota?.gemini.exhausted && quota.next === "groq" ? (
        <RefreshCwIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
      ) : (
        <InfoIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
      )}
      <p>{message}</p>
    </div>
  )
}

/** "via Groq" tag on results (TAD 6.5). */
export function ProviderTag({ provider, model }: { provider: "gemini" | "groq"; model: string }) {
  return (
    <span className="text-xs font-semibold text-pow-dark-grey" title={model}>
      via {provider === "gemini" ? "Gemini" : "Groq"}
      {model === "recorded-fixture" ? " (test answers)" : ""}
    </span>
  )
}
