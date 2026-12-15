/**
 * The optional link at the end of a library point, shown as its label
 * ("Case study", "Demo") and clickable in resumes. A blank label reads "Link".
 *
 * Shared by the browser and the server: no React or Supabase here.
 */

export const MAX_LINK = 500
export const MAX_LINK_LABEL = 30
export const DEFAULT_LINK_LABEL = "Link"
/** Offered as the label is typed; any short label works. */
export const LINK_LABEL_SUGGESTIONS = ["Case study", "Demo", "Link"] as const

export const linkLabel = (label: string | null | undefined) => label?.trim() || DEFAULT_LINK_LABEL

/** Blank fields are stored as null. */
export function linkFields(link: string, label: string): { link: string | null; link_label: string | null } {
  const l = link.trim().slice(0, MAX_LINK)
  return { link: l || null, link_label: l ? label.trim().slice(0, MAX_LINK_LABEL) || null : null }
}
