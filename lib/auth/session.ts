import "server-only"

import { connection } from "next/server"

import { createClient } from "@/lib/supabase/server"

/**
 * The signed-in user's client and id for Route Handlers, or null (TAD 5:
 * every handler checks first). connection() keeps GET handlers from being
 * prerendered at build time (cacheComponents).
 */
export async function currentUser() {
  await connection()
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const userId = data?.claims?.sub
  return userId ? { supabase, userId } : null
}

export const signInFirst = () => Response.json({ error: "Sign in first" }, { status: 401 })
