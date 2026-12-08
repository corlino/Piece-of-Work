"use server"

import { z } from "zod"

import { createClient } from "@/lib/supabase/server"

import { initialLetter } from "../lib/build"
import { letterSchema, readLetter } from "../lib/snapshot"

/**
 * Letter writes that validate the snapshot, as for resumes (TAD 5). They run
 * as the signed-in user, so Row Level Security still decides which rows they
 * touch.
 */

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string }

const NOT_SIGNED_IN = "You're signed out. Sign in again to keep working."
const UNSAVEABLE = "This letter has content that can't be saved."

async function signedInClient() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  return data?.claims?.sub ? supabase : null
}

const createInput = z.object({
  title: z.string().trim().min(1, "Give the letter a title.").max(120, "Keep the title under 120 characters."),
  jobId: z.uuid().nullable(),
})

/** New letter: profile as the header, the job's company as the recipient, empty paragraphs. */
export async function createLetter(input: z.input<typeof createInput>): Promise<ActionResult<{ id: string }>> {
  const parsed = createInput.safeParse(input)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the details." }
  const supabase = await signedInClient()
  if (!supabase) return { ok: false, error: NOT_SIGNED_IN }

  const jobId = parsed.data.jobId
  const [{ data: profile }, job, previous] = await Promise.all([
    supabase.from("profiles").select("*").maybeSingle(),
    jobId ? supabase.from("jobs").select("title, company").eq("id", jobId).maybeSingle() : Promise.resolve({ data: null }),
    // Company research carries over from the job's last letter.
    jobId
      ? supabase.from("cover_letters").select("draft").eq("job_id", jobId).order("updated_at", { ascending: false }).limit(1).maybeSingle()
      : Promise.resolve({ data: null }),
  ])
  const draft = initialLetter(profile, job.data ?? null)
  const research = previous.data ? readLetter(previous.data.draft)?.research : undefined
  if (research) draft.research = research
  const { data, error } = await supabase
    .from("cover_letters")
    .insert({ title: parsed.data.title, job_id: jobId, draft })
    .select("id")
    .single()
  if (error) return { ok: false, error: "Couldn't create the letter. Try again." }
  return { ok: true, data: { id: data.id } }
}

const letterId = z.uuid()

/** Autosave. Returns the server's updated_at. */
export async function saveLetterDraft(id: string, draft: unknown): Promise<ActionResult<{ updatedAt: string }>> {
  const parsedId = letterId.safeParse(id)
  const parsed = letterSchema.safeParse(draft)
  if (!parsedId.success || !parsed.success) return { ok: false, error: UNSAVEABLE }
  const supabase = await signedInClient()
  if (!supabase) return { ok: false, error: NOT_SIGNED_IN }

  const { data, error } = await supabase
    .from("cover_letters")
    .update({ draft: parsed.data })
    .eq("id", parsedId.data)
    .select("updated_at")
    .maybeSingle()
  if (error) return { ok: false, error: "Couldn't save. Check your connection." }
  if (!data) return { ok: false, error: "This letter no longer exists." }
  return { ok: true, data: { updatedAt: data.updated_at } }
}

const versionInput = z.object({
  note: z
    .string()
    .trim()
    .max(200, "Keep the note under 200 characters.")
    .transform((v) => v || null),
})

/** Save the draft and copy it into a new, immutable version. */
export async function saveLetterVersion(
  id: string,
  draft: unknown,
  input: z.input<typeof versionInput>,
): Promise<ActionResult<{ versionNo: number }>> {
  const parsedId = letterId.safeParse(id)
  const parsedDraft = letterSchema.safeParse(draft)
  const parsed = versionInput.safeParse(input)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the note." }
  if (!parsedId.success || !parsedDraft.success) return { ok: false, error: UNSAVEABLE }
  const supabase = await signedInClient()
  if (!supabase) return { ok: false, error: NOT_SIGNED_IN }

  const saved = await supabase.from("cover_letters").update({ draft: parsedDraft.data }).eq("id", parsedId.data).select("id").maybeSingle()
  if (saved.error || !saved.data) return { ok: false, error: "Couldn't save the version. Try again." }

  // Version numbers count up per letter; the unique key catches a race.
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data: last } = await supabase
      .from("cover_letter_versions")
      .select("version_no")
      .eq("letter_id", parsedId.data)
      .order("version_no", { ascending: false })
      .limit(1)
      .maybeSingle()
    const versionNo = (last?.version_no ?? 0) + 1
    const { error } = await supabase
      .from("cover_letter_versions")
      .insert({ letter_id: parsedId.data, version_no: versionNo, content: parsedDraft.data, note: parsed.data.note })
    if (!error) return { ok: true, data: { versionNo } }
    if (error.code !== "23505") break
  }
  return { ok: false, error: "Couldn't save the version. Try again." }
}
