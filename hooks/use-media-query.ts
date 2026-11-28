"use client"

import { useSyncExternalStore } from "react"

/** True when the media query matches. Server render assumes desktop (false for `(max-width…)`). */
export function useMediaQuery(query: string, serverValue = false) {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query)
      mql.addEventListener("change", onChange)
      return () => mql.removeEventListener("change", onChange)
    },
    () => window.matchMedia(query).matches,
    () => serverValue,
  )
}

/** Below 768px the board shows one stage at a time (TAD 7.3). */
export function useIsMobile() {
  return useMediaQuery("(max-width: 767px)")
}
