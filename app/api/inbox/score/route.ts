import { errorResponse, signedIn } from "@/features/ai/server/respond"
import { scoreInbox } from "@/features/inbox/server/score"

/** POST /api/inbox/score (PRD 3.8): AI level and fit for the newest unscored postings. */
export async function POST() {
  const supabase = await signedIn()
  if (!supabase) return Response.json({ error: "Sign in first" }, { status: 401 })
  try {
    return Response.json(await scoreInbox(supabase))
  } catch (error) {
    return errorResponse(error)
  }
}
