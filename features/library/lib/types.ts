import type { Database } from "@/lib/supabase/database.types"

type Tables = Database["public"]["Tables"]

export type LibraryCategory = Database["public"]["Enums"]["library_category"]
export type LibraryItemKind = Database["public"]["Enums"]["library_item_kind"]

export type LibraryEntryRow = Tables["library_entries"]["Row"]
export type LibraryEntryInsert = Tables["library_entries"]["Insert"]
export type LibraryItem = Tables["library_items"]["Row"]
export type Skill = Tables["skills"]["Row"]

/** An entry as the library loads it: with its items and linked skill ids. */
export type LibraryEntry = LibraryEntryRow & {
  library_items: LibraryItem[]
  skill_links: { skill_id: string }[]
}

/** A skill with the entries it is linked to. */
export type SkillWithLinks = Skill & { skill_links: { entry_id: string | null }[] }

/** Category-specific fields kept in library_entries.details (TAD 4.1). */
export type EntryDetails = {
  description?: string
  tools?: string[]
  field_of_study?: string
  credential_url?: string
  url?: string
  level?: string
}
