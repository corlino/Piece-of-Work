import "server-only"

import { createClient } from "@/lib/supabase/server"

import { AIError } from "./call-ai"
import { PipelineError } from "./pipeline"

const STATUS = { not_configured: 503, exhausted: 429, invalid_output: 502, failed: 502 } as const

/** The signed-in Supabase client, or null (TAD 5: every handler checks first). */
export async function signedIn() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  return data?.claims?.sub ? supabase : null
}

export function errorResponse(error: unknown): Response {
  if (error instanceof PipelineError) return Response.json({ error: error.message, code: error.code }, { status: error.status })
  if (error instanceof AIError) return Response.json({ error: error.message, code: error.code }, { status: STATUS[error.code] })
  console.error("[ai] unexpected error", error)
  return Response.json({ error: "Something went wrong. Try again.", code: "error" }, { status: 500 })
}
