"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"

export type SaveStatus = "saved" | "pending" | "saving" | "error"

const DELAY = 1_000

type SaveResult = { ok: true } | { ok: false; error: string }

/**
 * Debounced autosave (TAD 7.4) for a resume or letter draft: saves about a
 * second after the last change. Only one save runs at a time; changes made
 * while it runs are saved next. `flush` saves at once (before "Save version"
 * or leaving the page). `persist` writes one draft (a Server Action).
 */
export function useAutosave<T>(id: string, draft: T, dirty: boolean, persist: (id: string, draft: T) => Promise<SaveResult>) {
  const [status, setStatus] = useState<SaveStatus>("saved")
  const [error, setError] = useState<string | null>(null)
  const latest = useRef(draft)
  const savedRef = useRef<T | null>(dirty ? null : draft)
  const persistRef = useRef(persist)
  useLayoutEffect(() => {
    persistRef.current = persist
  }, [persist])
  const running = useRef<Promise<boolean> | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Track the newest draft for saves started from events and timers.
  useLayoutEffect(() => {
    latest.current = draft
  }, [draft])

  const save = useCallback(async (): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    // Wait for a save in flight, then save whatever is newest.
    while (running.current) await running.current
    const target = latest.current
    if (target === savedRef.current) {
      setStatus("saved")
      return true
    }
    setStatus("saving")
    const run = persistRef.current(id, target).then(
      (result) => {
        if (result.ok) {
          savedRef.current = target
          setError(null)
          setStatus(latest.current === target ? "saved" : "pending")
          return true
        }
        setError(result.error)
        setStatus("error")
        return false
      },
      () => {
        setError("Couldn't save. Check your connection.")
        setStatus("error")
        return false
      },
    )
    running.current = run
    try {
      return await run
    } finally {
      running.current = null
    }
  }, [id])

  useEffect(() => {
    if (draft === savedRef.current) return
    setStatus((s) => (s === "saving" ? s : "pending"))
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void save(), DELAY)
  }, [draft, save])

  // Warn before closing the tab with unsaved changes, and save on the way out.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (latest.current !== savedRef.current) {
        void save()
        e.preventDefault()
      }
    }
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload)
      // Navigating away inside the app: save what's left.
      if (latest.current !== savedRef.current) void save()
    }
  }, [save])

  return { status, error, flush: save }
}
