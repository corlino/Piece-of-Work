import { z } from "zod"

import { errorResponse, signedIn } from "@/features/ai/server/respond"
import { postingDetails } from "@/features/inbox/server/details"

const body = z.object({ itemId: z.uuid() })

/** POST /api/inbox/details (PRD 3.8): job fields read from an inbox posting's page, for Add to Interested. */
export async function POST(request: Request) {
  const supabase = await signedIn()
  if (!supabase) return Response.json({ error: "Sign in first" }, { status: 401 })
  const parsed = body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 })
  try {
    const details = await postingDetails(supabase, parsed.data.itemId)
    if (!details) return Response.json({ error: "Posting not found" }, { status: 404 })
    return Response.json(details)
  } catch (error) {
    return errorResponse(error)
  }
}
