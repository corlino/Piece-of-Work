import { createBrowserClient } from "@supabase/ssr"

import type { Database } from "./database.types"
import { supabaseEnv } from "./env"

/** Supabase client for Client Components. Data access is enforced by RLS. */
export function createClient() {
  const { url, key } = supabaseEnv()
  return createBrowserClient<Database>(url, key)
}
