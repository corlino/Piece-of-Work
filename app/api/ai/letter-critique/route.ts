import { z } from "zod"

import { errorResponse, signedIn } from "@/features/ai/server/respond"
import { critiqueLetter } from "@/features/letters/server/critique"

const body = z.object({ letterId: z.uuid(), versionNo: z.number().int().positive() })

/** POST /api/ai/letter-critique (PRD 8): critique one saved letter version. */
export async function POST(request: Request) {
  const supabase = await signedIn()
  if (!supabase) return Response.json({ error: "Sign in first" }, { status: 401 })
  const parsed = body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 })
  try {
    return Response.json(await critiqueLetter(supabase, parsed.data))
  } catch (error) {
    return errorResponse(error)
  }
}
