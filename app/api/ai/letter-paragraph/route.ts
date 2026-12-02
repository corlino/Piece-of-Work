import { z } from "zod"

import { errorResponse, signedIn } from "@/features/ai/server/respond"
import { picksSchema, TONES } from "@/features/letters/lib/ai"
import { letterSchema } from "@/features/letters/lib/snapshot"
import { rewriteParagraph } from "@/features/letters/server/draft"

const body = z.object({
  letterId: z.uuid(),
  /** The editor's current draft, which may be newer than the saved one. */
  draft: letterSchema,
  paragraphId: z.string().min(1).max(64),
  picks: picksSchema,
  tone: z.enum(TONES),
  request: z.string().trim().max(300, "Keep the request under 300 characters.").default(""),
  /** A critique suggestion to apply, and the library rows it names. */
  suggestion: z.string().trim().max(1000).default(""),
  sources: z.array(z.uuid()).max(10).default([]),
})

/** POST /api/ai/letter-paragraph: rewrite one paragraph of a cover letter. */
export async function POST(request: Request) {
  const supabase = await signedIn()
  if (!supabase) return Response.json({ error: "Sign in first" }, { status: 401 })
  const parsed = body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Bad request" }, { status: 400 })
  try {
    return Response.json(await rewriteParagraph(supabase, parsed.data))
  } catch (error) {
    return errorResponse(error)
  }
}
