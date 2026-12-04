import { z } from "zod"

import type { Database } from "@/lib/supabase/database.types"

export type TableName = keyof Database["public"]["Tables"]

/**
 * Every table in the export (PL-02), in an order that reads well: account,
 * Job Watch (with its inbox), Panopticon, Resume Soup, Manifestos, AI. The `satisfies` check fails the
 * build if a table is added to the schema and left out here.
 */
export const EXPORT_TABLES = [
  "profiles",
  "settings",
  "jobs",
  "job_contacts",
  "job_notes",
  "job_events",
  "inbox_settings",
  "inbox_companies",
  "inbox_items",
  "library_entries",
  "library_items",
  "skills",
  "skill_links",
  "resumes",
  "resume_versions",
  "ai_analyses",
  "cover_letters",
  "cover_letter_versions",
  "cover_letter_critiques",
  "ai_critiques",
  "keyword_synonyms",
  "ai_usage",
  "ai_requests",
] as const satisfies readonly TableName[]

type Missing = Exclude<TableName, (typeof EXPORT_TABLES)[number]>
// If this errors, a table is missing from EXPORT_TABLES.
export const ALL_TABLES_EXPORTED: Missing extends never ? true : Missing = true

/** Stable order for paging through a table. */
export const ORDER_BY: Record<TableName, string[]> = {
  profiles: ["user_id"],
  settings: ["user_id"],
  inbox_settings: ["user_id"],
  ai_usage: ["day", "provider"],
  ...Object.fromEntries(
    EXPORT_TABLES.filter((t) => !["profiles", "settings", "inbox_settings", "ai_usage"].includes(t)).map((t) => [t, ["id"]]),
  ),
} as Record<TableName, string[]>

/**
 * Delete order for PL-03. Children go with their parents through
 * `on delete cascade` (job history, items, links, versions, critiques), but
 * each table is still listed so a missed cascade can't leave rows behind.
 */
export const DELETE_ORDER = [
  "ai_critiques",
  "cover_letter_critiques",
  "resume_versions",
  "resumes",
  "cover_letter_versions",
  "cover_letters",
  "ai_analyses",
  "inbox_items",
  "inbox_companies",
  "inbox_settings",
  "job_contacts",
  "job_notes",
  "jobs",
  "skill_links",
  "library_items",
  "library_entries",
  "skills",
  "keyword_synonyms",
  "ai_usage",
  "ai_requests",
  "settings",
  "profiles",
] as const satisfies readonly TableName[]

/** job_events has no delete grant (history is append-only); it goes with its job. */
export const CASCADE_ONLY: TableName[] = ["job_events"]

export const EXPORT_FORMAT = "piece-of-work-export"
export const EXPORT_VERSION = 1

export type DataExport = {
  format: typeof EXPORT_FORMAT
  version: typeof EXPORT_VERSION
  exportedAt: string
  counts: Record<string, number>
  tables: Record<string, unknown[]>
}

export function exportFileName(now: Date): string {
  return `piece-of-work-export-${now.toISOString().slice(0, 10)}.json`
}

/** Typed into the delete dialog and checked again by DELETE /api/account. */
export const DELETE_CONFIRMATION = "DELETE"

const DeleteRequest = z.object({
  /** The word the person typed; guards against an accidental request. */
  confirm: z.literal(DELETE_CONFIRMATION),
  /** Also remove the sign-in account (needs SUPABASE_SECRET_KEY). */
  account: z.boolean().default(false),
})

/** The body of DELETE /api/account, or null unless it carries the confirmation. */
export function parseDeleteRequest(body: unknown): { account: boolean } | null {
  const parsed = DeleteRequest.safeParse(body)
  return parsed.success ? { account: parsed.data.account } : null
}
