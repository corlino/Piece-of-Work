import { timingSafeEqual } from "node:crypto"

import { connection } from "next/server"

import { refreshInbox } from "@/features/inbox/server/refresh"
import { currentUser, signInFirst } from "@/lib/auth/session"
import { createAdminClient } from "@/lib/supabase/admin"

/** "Refresh now" waits this long between runs (PRD 3.8). */
const MANUAL_GAP_MS = 15 * 60_000

function authorizedCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim()
  const header = request.headers.get("authorization") ?? ""
  if (!secret || secret.length < 16) return false
  const expected = Buffer.from(`Bearer ${secret}`)
  const given = Buffer.from(header)
  return given.length === expected.length && timingSafeEqual(given, expected)
}

/**
 * GET /api/inbox/refresh — the daily Vercel cron job (vercel.json). Vercel
 * sends `Authorization: Bearer $CRON_SECRET`. There is no signed-in user,
 * so it uses the secret-key client and refreshes everyone with the inbox on.
 * Fetching and filtering only: AI scoring happens when the inbox is opened.
 */
export async function GET(request: Request) {
  await connection()
  if (!authorizedCron(request)) return Response.json({ error: "Unauthorized" }, { status: 401 })
  const admin = createAdminClient()
  if (!admin) return Response.json({ error: "SUPABASE_SECRET_KEY isn't set." }, { status: 503 })
  const { data: users, error } = await admin.from("inbox_settings").select("user_id").eq("enabled", true)
  if (error) return Response.json({ error: "Couldn't read inbox settings." }, { status: 500 })
  let added = 0
  let failed = 0
  for (const { user_id } of users ?? []) {
    try {
      added += (await refreshInbox(admin, user_id)).added
    } catch (e) {
      failed++
      console.error("[inbox] cron refresh failed", e instanceof Error ? e.message : e)
    }
  }
  return Response.json({ users: users?.length ?? 0, added, failed })
}

/** POST /api/inbox/refresh — "Refresh now" for the signed-in person. */
export async function POST() {
  const user = await currentUser()
  if (!user) return signInFirst()
  const { data: settings } = await user.supabase.from("inbox_settings").select("enabled, refreshed_at").maybeSingle()
  if (!settings?.enabled) return Response.json({ error: "Turn the inbox on in Settings first." }, { status: 400 })
  if (settings.refreshed_at) {
    const wait = MANUAL_GAP_MS - (Date.now() - Date.parse(settings.refreshed_at))
    if (wait > 0) {
      const minutes = Math.ceil(wait / 60_000)
      return Response.json(
        { error: `The inbox was refreshed a moment ago. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`, code: "too_soon" },
        { status: 429 },
      )
    }
  }
  try {
    return Response.json(await refreshInbox(user.supabase, user.userId))
  } catch (e) {
    console.error("[inbox] refresh failed", e instanceof Error ? e.message : e)
    return Response.json({ error: "Couldn't refresh the inbox. Try again." }, { status: 500 })
  }
}
