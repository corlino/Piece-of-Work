/** Routes reachable without signing in. */
export const PUBLIC_PATHS = ["/login"] as const

export const DEFAULT_SIGNED_IN_PATH = "/jobs"

export function isPublicPath(pathname: string) {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))
}

/**
 * Where to send the user after signing in. Only same-site paths are allowed,
 * so a crafted ?next= link cannot bounce the user to another site.
 */
export function safeNextPath(next: string | null | undefined) {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return DEFAULT_SIGNED_IN_PATH
  }
  if (isPublicPath(next.split(/[?#]/)[0])) return DEFAULT_SIGNED_IN_PATH
  return next
}
