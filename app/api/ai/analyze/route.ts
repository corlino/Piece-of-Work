import { z } from "zod"

import { analyze } from "@/features/ai/server/pipeline"
import { errorResponse, signedIn } from "@/features/ai/server/respond"

const body = z.object({
  /** Exactly one of resumeId and letterId. */
  resumeId: z.uuid().optional(),
  letterId: z.uuid().optional(),
  /** A pasted description; without it the linked job's description is used. */
  jobDescription: z.string().max(20_000, "That job description is too long (20,000 characters at most).").optional(),
  refresh: z.boolean().default(false),
})

/** POST /api/ai/analyze (TAD 3.1, 5): job description analysis for a resume or cover letter. */
export async function POST(request: Request) {
  const supabase = await signedIn()
  if (!supabase) return Response.json({ error: "Sign in first" }, { status: 401 })
  const parsed = body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Bad request" }, { status: 400 })
  try {
    const { resumeId, letterId, jobDescription, refresh } = parsed.data
    if (Boolean(resumeId) === Boolean(letterId)) return Response.json({ error: "Bad request" }, { status: 400 })
    const target = resumeId ? ({ kind: "resume", id: resumeId } as const) : ({ kind: "letter", id: letterId! } as const)
    return Response.json(await analyze(supabase, { target, pastedDescription: jobDescription, refresh }))
  } catch (error) {
    return errorResponse(error)
  }
}
