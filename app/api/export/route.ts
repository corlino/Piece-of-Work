import { exportFileName } from "@/features/account/lib/tables"
import { exportAll } from "@/features/account/server/data"
import { currentUser, signInFirst } from "@/lib/auth/session"

/** GET /api/export: all of the user's data as one JSON file (PL-02, TAD 9.2). */
export async function GET() {
  const user = await currentUser()
  if (!user) return signInFirst()
  try {
    const now = new Date()
    const data = await exportAll(user.supabase, now)
    return new Response(JSON.stringify(data, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${exportFileName(now)}"`,
        "Cache-Control": "no-store",
      },
    })
  } catch (error) {
    console.error("[export] failed", error instanceof Error ? error.message : error)
    return Response.json({ error: "Couldn't export your data. Try again." }, { status: 500 })
  }
}
