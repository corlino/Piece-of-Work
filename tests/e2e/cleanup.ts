import { createClient } from "@supabase/supabase-js"

import type { Database } from "@/lib/supabase/database.types"

/**
 * Delete rows a test created, even when the test failed halfway. Signs in
 * as the owner (the same account the tests use) so RLS still applies.
 * Each call deletes only exact, unique names created by that test.
 */
export async function deleteTestData(names: { jobTitles?: string[]; entryTitles?: string[]; skillNames?: string[] }) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  const email = process.env.OWNER_EMAIL
  const password = process.env.E2E_PASSWORD
  if (!url || !key || !email || !password) return

  const supabase = createClient<Database>(url, key, { auth: { persistSession: false } })
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) return
  try {
    if (names.jobTitles?.length) await supabase.from("jobs").delete().in("title", names.jobTitles)
    if (names.entryTitles?.length) await supabase.from("library_entries").delete().in("title", names.entryTitles)
    if (names.skillNames?.length) await supabase.from("skills").delete().in("name", names.skillNames)
  } finally {
    await supabase.auth.signOut({ scope: "local" })
  }
}
