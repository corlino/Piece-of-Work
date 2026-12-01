"use client"

import { useCallback, useState, useSyncExternalStore } from "react"

const key = (resumeId: string) => `pow:builder-collapsed:${resumeId}`

function read(resumeId: string): string[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key(resumeId)) ?? "[]")
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []
  } catch {
    return []
  }
}

function write(resumeId: string, ids: Set<string>) {
  try {
    window.localStorage.setItem(key(resumeId), JSON.stringify([...ids]))
  } catch {
    // Private windows can refuse storage; collapsing still works for this visit.
  }
}

const noop = () => () => {}

/**
 * Which builder cards (details, header, sections, entries) are collapsed.
 * Remembered per resume in this browser only, so a long resume stays tidy
 * between visits. Everything starts open on the server and on first paint.
 */
export function useCollapsed(resumeId: string) {
  // Stored ids are read once after hydration (the server snapshot is empty).
  const stored = useSyncExternalStore(
    noop,
    () => storedOnce(resumeId),
    () => EMPTY
  )
  const [changed, setChanged] = useState<Set<string> | null>(null)
  const collapsed = changed ?? stored

  const save = useCallback(
    (next: Set<string>) => {
      setChanged(next)
      write(resumeId, next)
    },
    [resumeId]
  )

  const toggle = useCallback(
    (id: string) => {
      const next = new Set(collapsed)
      if (!next.delete(id)) next.add(id)
      save(next)
    },
    [collapsed, save]
  )

  const setAll = useCallback((ids: string[]) => save(new Set(ids)), [save])

  return { collapsed: collapsed as ReadonlySet<string>, toggle, setAll }
}

const EMPTY: Set<string> = new Set()
const cache = new Map<string, Set<string>>()

/** A stable snapshot per resume, as useSyncExternalStore requires. */
function storedOnce(resumeId: string): Set<string> {
  let value = cache.get(resumeId)
  if (!value) {
    value = new Set(read(resumeId))
    cache.set(resumeId, value)
  }
  return value
}
