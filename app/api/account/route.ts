import { DELETE_CONFIRMATION, parseDeleteRequest } from "@/features/account/lib/tables"
import { deleteAllData } from "@/features/account/server/data"
import { currentUser, signInFirst } from "@/lib/auth/session"
import { createAdminClient } from "@/lib/supabase/admin"

/**
 * DELETE /api/account (PL-03, TAD 5): removes every row the user owns and,
 * if asked, their auth user, then signs out of this device when the account
 * is gone.
 */
export async function DELETE(request: Request) {
  const user = await currentUser()
  if (!user) return signInFirst()

  const parsed = parseDeleteRequest(await request.json().catch(() => null))
  if (!parsed) {
    return Response.json({ error: `Type ${DELETE_CONFIRMATION} to confirm.` }, { status: 400 })
  }

  // Check before deleting anything, so a half-done request can't happen.
  const admin = parsed.account ? createAdminClient() : null
  if (parsed.account && !admin) {
    return Response.json(
      { error: "Deleting the sign-in account isn't set up on this server (SUPABASE_SECRET_KEY). Nothing was deleted." },
      { status: 503 },
    )
  }

  try {
    await deleteAllData(user.supabase, user.userId)
  } catch (error) {
    console.error("[account] delete failed", error instanceof Error ? error.message : error)
    return Response.json({ error: "Couldn't delete everything. Try again; nothing is lost by retrying." }, { status: 500 })
  }

  if (admin) {
    const { error } = await admin.auth.admin.deleteUser(user.userId)
    if (error) {
      console.error("[account] auth user delete failed", error.message)
      return Response.json(
        { error: "Your data was deleted, but the sign-in account wasn't. Try again." },
        { status: 500 },
      )
    }
    await user.supabase.auth.signOut({ scope: "local" })
  }

  return Response.json({ ok: true, account: parsed.account })
}
