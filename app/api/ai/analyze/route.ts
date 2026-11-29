import { z } from "zod"

import { analyze } from "@/features/ai/server/pipeline"
import { errorResponse, signedIn } from "@/features/ai/server/respond"

const body = z.object({
  resumeId: z.uuid(),
  /** A pasted description; without it the linked job's description is used. */
  jobDescription: z.string().max(20_000, "That job description is too long (20,000 characters at most).").optional(),
  refresh: z.boolean().default(false),
})

/** POST /api/ai/analyze (TAD 3.1, 5): job description analysis for a resume. */
export async function POST(request: Request) {
  const supabase = await signedIn()
  if (!supabase) return Response.json({ error: "Sign in first" }, { status: 401 })
  const parsed = body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Bad request" }, { status: 400 })
  try {
    const { resumeId, jobDescription, refresh } = parsed.data
    return Response.json(await analyze(supabase, { resumeId, pastedDescription: jobDescription, refresh }))
  } catch (error) {
    return errorResponse(error)
  }
}
