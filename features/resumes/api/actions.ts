"use server"

import { z } from "zod"

import { createClient } from "@/lib/supabase/server"

import { initialSnapshot } from "../lib/build"
import { snapshotSchema } from "../lib/snapshot"

/**
 * Resume writes that validate the snapshot (TAD 5). They run as the
 * signed-in user, so Row Level Security still decides which rows they touch.
 */

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string }

const NOT_SIGNED_IN = "You're signed out. Sign in again to keep working."

async function signedInClient() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  return data?.claims?.sub ? supabase : null
}

const createInput = z.object({
  title: z.string().trim().min(1, "Give the resume a title.").max(120, "Keep the title under 120 characters."),
  jobId: z.uuid().nullable(),
})

/** New resume, with the profile as its header and the usual empty sections. */
export async function createResume(input: z.input<typeof createInput>): Promise<ActionResult<{ id: string }>> {
  const parsed = createInput.safeParse(input)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the details." }
  const supabase = await signedInClient()
  if (!supabase) return { ok: false, error: NOT_SIGNED_IN }

  const { data: profile } = await supabase.from("profiles").select("*").maybeSingle()
  const { data, error } = await supabase
    .from("resumes")
    .insert({ title: parsed.data.title, job_id: parsed.data.jobId, draft: initialSnapshot(profile) })
    .select("id")
    .single()
  if (error) return { ok: false, error: "Couldn't create the resume. Try again." }
  return { ok: true, data: { id: data.id } }
}

const resumeId = z.uuid()

/** Autosave (TAD 7.4). Returns the server's updated_at. */
export async function saveResumeDraft(id: string, draft: unknown): Promise<ActionResult<{ updatedAt: string }>> {
  const parsedId = resumeId.safeParse(id)
  const parsed = snapshotSchema.safeParse(draft)
  if (!parsedId.success || !parsed.success) return { ok: false, error: "This resume has content that can't be saved." }
  const supabase = await signedInClient()
  if (!supabase) return { ok: false, error: NOT_SIGNED_IN }

  const { data, error } = await supabase
    .from("resumes")
    .update({ draft: parsed.data })
    .eq("id", parsedId.data)
    .select("updated_at")
    .maybeSingle()
  if (error) return { ok: false, error: "Couldn't save. Check your connection." }
  if (!data) return { ok: false, error: "This resume no longer exists." }
  return { ok: true, data: { updatedAt: data.updated_at } }
}

const versionInput = z.object({
  note: z
    .string()
    .trim()
    .max(200, "Keep the note under 200 characters.")
    .transform((v) => v || null),
})

/**
 * Save the given draft and copy it into a new, immutable version (RS-13).
 * Version numbers count up per resume; the unique key catches a race.
 */
export async function saveResumeVersion(
  id: string,
  draft: unknown,
  input: z.input<typeof versionInput>,
): Promise<ActionResult<{ versionNo: number }>> {
  const parsedId = resumeId.safeParse(id)
  const parsedDraft = snapshotSchema.safeParse(draft)
  const parsed = versionInput.safeParse(input)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the note." }
  if (!parsedId.success || !parsedDraft.success) return { ok: false, error: "This resume has content that can't be saved." }
  const supabase = await signedInClient()
  if (!supabase) return { ok: false, error: NOT_SIGNED_IN }

  const saved = await supabase.from("resumes").update({ draft: parsedDraft.data }).eq("id", parsedId.data).select("id").maybeSingle()
  if (saved.error || !saved.data) return { ok: false, error: "Couldn't save the version. Try again." }

  for (let attempt = 0; attempt < 2; attempt++) {
    const { data: last } = await supabase
      .from("resume_versions")
      .select("version_no")
      .eq("resume_id", parsedId.data)
      .order("version_no", { ascending: false })
      .limit(1)
      .maybeSingle()
    const versionNo = (last?.version_no ?? 0) + 1
    const { error } = await supabase
      .from("resume_versions")
      .insert({ resume_id: parsedId.data, version_no: versionNo, content: parsedDraft.data, note: parsed.data.note })
    if (!error) return { ok: true, data: { versionNo } }
    if (error.code !== "23505") break
  }
  return { ok: false, error: "Couldn't save the version. Try again." }
}
