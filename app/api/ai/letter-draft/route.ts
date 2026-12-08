import { z } from "zod"

import { errorResponse, signedIn } from "@/features/ai/server/respond"
import { LENGTHS, picksSchema, TONES } from "@/features/letters/lib/ai"
import { researchSchema } from "@/features/letters/lib/snapshot"
import { draftLetter } from "@/features/letters/server/draft"

const body = z.object({
  letterId: z.uuid(),
  picks: picksSchema,
  tone: z.enum(TONES),
  length: z.enum(LENGTHS),
  research: researchSchema.optional(),
})

/** POST /api/ai/letter-draft (PRD 8): a cover letter's first draft from the ticked highlights. */
export async function POST(request: Request) {
  const supabase = await signedIn()
  if (!supabase) return Response.json({ error: "Sign in first" }, { status: 401 })
  const parsed = body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 })
  try {
    return Response.json(await draftLetter(supabase, parsed.data))
  } catch (error) {
    return errorResponse(error)
  }
}
