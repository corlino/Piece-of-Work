import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"

import type { Database } from "@/lib/supabase/database.types"

import {
  DELETE_ORDER,
  EXPORT_FORMAT,
  EXPORT_TABLES,
  EXPORT_VERSION,
  ORDER_BY,
  type DataExport,
  type TableName,
} from "../lib/tables"

type Supabase = SupabaseClient<Database>

/** Supabase caps a select at 1,000 rows, so each table is read in pages. */
export const PAGE_SIZE = 1000

// The tables are looped over by name, which the generated types can't follow.
const untyped = (supabase: Supabase) => supabase as unknown as SupabaseClient

async function readTable(supabase: Supabase, table: TableName): Promise<unknown[]> {
  const rows: unknown[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    let query = untyped(supabase).from(table).select("*")
    for (const column of ORDER_BY[table]) query = query.order(column)
    const { data, error } = await query.range(from, from + PAGE_SIZE - 1)
    if (error) throw new Error(`Couldn't read ${table}: ${error.message}`)
    rows.push(...(data ?? []))
    if (!data || data.length < PAGE_SIZE) return rows
  }
}

/**
 * Everything the signed-in user owns, as one JSON document (PL-02). Reads go
 * through the user's own client, so RLS guarantees only their rows appear.
 */
export async function exportAll(supabase: Supabase, now = new Date()): Promise<DataExport> {
  const tables: Record<string, unknown[]> = {}
  for (const table of EXPORT_TABLES) tables[table] = await readTable(supabase, table)
  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: now.toISOString(),
    counts: Object.fromEntries(Object.entries(tables).map(([t, rows]) => [t, rows.length])),
    tables,
  }
}

/**
 * Delete every row the user owns (PL-03), parents after children, then check
 * that nothing is left. Uses the user's own client: RLS limits each delete to
 * their rows, and job history goes with its job by cascade.
 */
export async function deleteAllData(supabase: Supabase, userId: string): Promise<void> {
  for (const table of DELETE_ORDER) {
    const { error } = await untyped(supabase).from(table).delete().eq("user_id", userId)
    if (error) throw new Error(`Couldn't delete ${table}: ${error.message}`)
  }
  for (const table of EXPORT_TABLES) {
    const { count, error } = await untyped(supabase).from(table).select("*", { count: "exact", head: true })
    if (error) throw new Error(`Couldn't check ${table}: ${error.message}`)
    if (count) throw new Error(`${count} rows were left in ${table}`)
  }
}
