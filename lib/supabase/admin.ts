import "server-only"

import { createClient } from "@supabase/supabase-js"

import type { Database } from "./database.types"
import { supabaseEnv } from "./env"

/**
 * Admin client with the secret key: bypasses RLS. Use only for work a user
 * can't do with their own session, such as deleting their auth account.
 * Returns null when SUPABASE_SECRET_KEY isn't set.
 */
export function createAdminClient() {
  const secret = process.env.SUPABASE_SECRET_KEY?.trim()
  if (!secret) return null
  return createClient<Database>(supabaseEnv().url, secret, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}
