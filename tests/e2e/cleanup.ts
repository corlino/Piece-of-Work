import { createClient, type SupabaseClient } from "@supabase/supabase-js"

import type { Database } from "@/lib/supabase/database.types"

/**
 * Run `fn` with a Supabase client signed in as the owner (the same account
 * the tests use), so RLS still applies. Returns undefined when the test
 * environment has no credentials.
 */
export async function withOwner<T>(fn: (supabase: SupabaseClient<Database>) => Promise<T>): Promise<T | undefined> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  const email = process.env.OWNER_EMAIL
  const password = process.env.E2E_PASSWORD
  if (!url || !key || !email || !password) return undefined

  const supabase = createClient<Database>(url, key, { auth: { persistSession: false } })
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw new Error(`Test sign-in failed: ${error.message}`)
  try {
    return await fn(supabase)
  } finally {
    await supabase.auth.signOut({ scope: "local" })
  }
}

/**
 * Delete rows a test created, even when the test failed halfway. Each call
 * deletes only exact, unique names created by that test.
 */
export async function deleteTestData(names: {
  jobTitles?: string[]
  entryTitles?: string[]
  skillNames?: string[]
  resumeTitles?: string[]
  letterTitles?: string[]
}) {
  await withOwner(async (supabase) => {
    if (names.resumeTitles?.length) {
      // Analyses outlive their resume and job (they're a cache), so remove them first.
      const { data } = await supabase.from("resumes").select("analysis_id").in("title", names.resumeTitles)
      const analyses = (data ?? []).map((r) => r.analysis_id).filter((id): id is string => Boolean(id))
      await supabase.from("resumes").delete().in("title", names.resumeTitles)
      if (analyses.length) await supabase.from("ai_analyses").delete().in("id", analyses)
    }
    if (names.letterTitles?.length) {
      const { data } = await supabase.from("cover_letters").select("analysis_id").in("title", names.letterTitles)
      const analyses = (data ?? []).map((r) => r.analysis_id).filter((id): id is string => Boolean(id))
      await supabase.from("cover_letters").delete().in("title", names.letterTitles)
      if (analyses.length) await supabase.from("ai_analyses").delete().in("id", analyses)
    }
    if (names.jobTitles?.length) await supabase.from("jobs").delete().in("title", names.jobTitles)
    if (names.entryTitles?.length) await supabase.from("library_entries").delete().in("title", names.entryTitles)
    if (names.skillNames?.length) await supabase.from("skills").delete().in("name", names.skillNames)
  }).catch(() => undefined)
}
