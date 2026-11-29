import { z } from "zod"

import { critique } from "@/features/ai/server/pipeline"
import { errorResponse, signedIn } from "@/features/ai/server/respond"

const body = z.object({ resumeId: z.uuid(), versionNo: z.number().int().positive() })

/** POST /api/ai/critique (TAD 5): critique one saved resume version. */
export async function POST(request: Request) {
  const supabase = await signedIn()
  if (!supabase) return Response.json({ error: "Sign in first" }, { status: 401 })
  const parsed = body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 })
  try {
    return Response.json(await critique(supabase, parsed.data))
  } catch (error) {
    return errorResponse(error)
  }
}
