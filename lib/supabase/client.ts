import { createBrowserClient } from "@supabase/ssr"
import type { SupabaseClient } from "@supabase/supabase-js"

import type { Database } from "./database.types"
import { supabaseEnv } from "./env"

let browserClient: SupabaseClient<Database> | undefined

/**
 * Supabase client for Client Components (one per tab). Data access is
 * enforced by RLS.
 */
export function createClient() {
  if (!browserClient) {
    const { url, key } = supabaseEnv()
    browserClient = createBrowserClient<Database>(url, key)
  }
  return browserClient
}
