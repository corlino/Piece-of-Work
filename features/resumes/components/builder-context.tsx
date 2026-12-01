"use client"

import { createContext, useContext } from "react"

import type { LibraryEntry, LibraryItem, SkillWithLinks } from "@/features/library/lib/types"

import type { ResumeSnapshot } from "../lib/snapshot"

export type LibraryLookup = {
  entries: LibraryEntry[]
  skills: SkillWithLinks[]
  entriesById: Map<string, LibraryEntry>
  items: Map<string, LibraryItem>
  skillsById: Map<string, SkillWithLinks>
}

type BuilderContextValue = {
  draft: ResumeSnapshot
  update: (fn: (draft: ResumeSnapshot) => ResumeSnapshot) => void
  library: LibraryLookup
  /** Say something to screen readers through the builder's live region. */
  announce: (message: string) => void
  /** Ids of the cards that are collapsed ("details", "header", section and entry ids). */
  collapsed: ReadonlySet<string>
  toggle: (id: string) => void
}

export const BuilderContext = createContext<BuilderContextValue | null>(null)

export function useBuilder() {
  const value = useContext(BuilderContext)
  if (!value) throw new Error("useBuilder must be used inside the resume builder")
  return value
}

export function buildLookup(entries: LibraryEntry[], skills: SkillWithLinks[]): LibraryLookup {
  return {
    entries,
    skills,
    entriesById: new Map(entries.map((e) => [e.id, e])),
    items: new Map(entries.flatMap((e) => e.library_items.map((i) => [i.id, i] as const))),
    skillsById: new Map(skills.map((s) => [s.id, s])),
  }
}

/**
 * After an up/down move, keep focus on the pressed button, or on its twin
 * once the element reaches the end of its list (it becomes disabled).
 */
export function focusAfterMove(prefix: string, direction: -1 | 1) {
  requestAnimationFrame(() => {
    const pressed = document.getElementById(`${prefix}-${direction === -1 ? "up" : "down"}`) as HTMLButtonElement | null
    const twin = document.getElementById(`${prefix}-${direction === -1 ? "down" : "up"}`) as HTMLButtonElement | null
    if (pressed && !pressed.disabled) pressed.focus()
    else twin?.focus()
  })
}
