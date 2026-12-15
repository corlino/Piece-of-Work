"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { createClient } from "@/lib/supabase/client"
import { unwrap } from "@/lib/supabase/unwrap"

import { nextSortOrder } from "../lib/items"
import type {
  LibraryEntry,
  LibraryEntryInsert,
  LibraryItem,
  LibraryItemKind,
  Skill,
  SkillWithLinks,
} from "../lib/types"

export const libraryKeys = {
  all: ["library"] as const,
  entries: () => [...libraryKeys.all, "entries"] as const,
  skills: () => [...libraryKeys.all, "skills"] as const,
}

/** Browser → Supabase under RLS (TAD 5). The whole library loads in one query. */
export function useLibraryEntries() {
  return useQuery({
    queryKey: libraryKeys.entries(),
    queryFn: async (): Promise<LibraryEntry[]> =>
      unwrap(
        await createClient()
          .from("library_entries")
          .select("*, library_items(*), skill_links(skill_id)")
          .order("created_at"),
      ) as LibraryEntry[],
  })
}

export function useSkills() {
  return useQuery({
    queryKey: libraryKeys.skills(),
    queryFn: async (): Promise<SkillWithLinks[]> =>
      unwrap(await createClient().from("skills").select("*, skill_links(entry_id)").order("name")) as SkillWithLinks[],
  })
}

/** Refetch everything the library shows after a change. */
function useInvalidateLibrary() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: libraryKeys.all })
}

type EntryPayload = Omit<LibraryEntryInsert, "user_id">

export function useSaveEntry() {
  const invalidate = useInvalidateLibrary()
  return useMutation({
    mutationFn: async ({ id, entry }: { id?: string; entry: EntryPayload }) => {
      const supabase = createClient()
      const query = id
        ? supabase.from("library_entries").update(entry).eq("id", id)
        : supabase.from("library_entries").insert(entry)
      return unwrap(await query.select().single())
    },
    onSuccess: invalidate,
  })
}

export function useDeleteEntry() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await createClient().from("library_entries").delete().eq("id", id)
      if (error) throw new Error(error.message)
    },
    // Refresh in the background (not awaited) so the caller can navigate away
    // before the entry page re-renders without its entry.
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: libraryKeys.all })
    },
  })
}

export function useAddItem(entryId: string) {
  const invalidate = useInvalidateLibrary()
  return useMutation({
    mutationFn: async ({
      kind,
      text,
      siblings,
      link = null,
      link_label = null,
    }: {
      kind: LibraryItemKind
      text: string
      siblings: LibraryItem[]
      link?: string | null
      link_label?: string | null
    }) =>
      unwrap(
        await createClient()
          .from("library_items")
          .insert({ entry_id: entryId, kind, text, link, link_label, sort_order: nextSortOrder(siblings) })
          .select()
          .single(),
      ),
    onSuccess: invalidate,
  })
}

export function useUpdateItem() {
  const invalidate = useInvalidateLibrary()
  return useMutation({
    mutationFn: async ({ id, ...fields }: { id: string; text: string; link: string | null; link_label: string | null }) => {
      const { error } = await createClient().from("library_items").update(fields).eq("id", id)
      if (error) throw new Error(error.message)
    },
    onSuccess: invalidate,
  })
}

export function useDeleteItem() {
  const invalidate = useInvalidateLibrary()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await createClient().from("library_items").delete().eq("id", id)
      if (error) throw new Error(error.message)
    },
    onSuccess: invalidate,
  })
}

/** Move an item up or down within its list, updating the cache straight away. */
export function useMoveItem() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (changes: { id: string; sort_order: number }[]) => {
      const supabase = createClient()
      const results = await Promise.all(
        changes.map((c) => supabase.from("library_items").update({ sort_order: c.sort_order }).eq("id", c.id)),
      )
      const failed = results.find((r) => r.error)
      if (failed?.error) throw new Error(failed.error.message)
    },
    onMutate: async (changes) => {
      await queryClient.cancelQueries({ queryKey: libraryKeys.entries() })
      const previous = queryClient.getQueryData<LibraryEntry[]>(libraryKeys.entries())
      const order = new Map(changes.map((c) => [c.id, c.sort_order]))
      queryClient.setQueryData<LibraryEntry[]>(libraryKeys.entries(), (entries) =>
        entries?.map((e) => ({
          ...e,
          library_items: e.library_items.map((i) => (order.has(i.id) ? { ...i, sort_order: order.get(i.id)! } : i)),
        })),
      )
      return { previous }
    },
    onError: (_err, _changes, context) => {
      if (context?.previous) queryClient.setQueryData(libraryKeys.entries(), context.previous)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: libraryKeys.entries() }),
  })
}

export function useSaveSkill() {
  const invalidate = useInvalidateLibrary()
  return useMutation({
    mutationFn: async ({
      id,
      skill,
    }: {
      id?: string
      skill: { name: string; description: string | null; proficiency: number | null }
    }): Promise<Skill> => {
      const supabase = createClient()
      const query = id ? supabase.from("skills").update(skill).eq("id", id) : supabase.from("skills").insert(skill)
      const { data, error } = await query.select().single()
      if (error) {
        // Unique (user, lower(name)) index.
        if (error.code === "23505") throw new Error("You already have a skill with that name.")
        throw new Error(error.message)
      }
      return data
    },
    onSuccess: invalidate,
  })
}

export function useDeleteSkill() {
  const invalidate = useInvalidateLibrary()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await createClient().from("skills").delete().eq("id", id)
      if (error) throw new Error(error.message)
    },
    onSuccess: invalidate,
  })
}

/**
 * Link a skill to an entry by name, creating the skill if it's new.
 * Matching ignores case, like the database's unique index.
 */
export function useLinkSkill(entryId: string) {
  const invalidate = useInvalidateLibrary()
  return useMutation({
    mutationFn: async ({ name, skills }: { name: string; skills: SkillWithLinks[] }) => {
      const supabase = createClient()
      let skill: Pick<Skill, "id"> | undefined = skills.find(
        (s) => s.name.trim().toLowerCase() === name.trim().toLowerCase(),
      )
      if (!skill) skill = unwrap(await supabase.from("skills").insert({ name: name.trim() }).select("id").single())
      const { error } = await supabase.from("skill_links").insert({ skill_id: skill.id, entry_id: entryId })
      // Already linked is fine.
      if (error && error.code !== "23505") throw new Error(error.message)
    },
    onSuccess: invalidate,
  })
}

export function useUnlinkSkill(entryId: string) {
  const invalidate = useInvalidateLibrary()
  return useMutation({
    mutationFn: async (skillId: string) => {
      const { error } = await createClient()
        .from("skill_links")
        .delete()
        .eq("skill_id", skillId)
        .eq("entry_id", entryId)
      if (error) throw new Error(error.message)
    },
    onSuccess: invalidate,
  })
}
