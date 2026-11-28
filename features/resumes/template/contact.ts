import type { ResumeEntry, ResumeHeader } from "../lib/snapshot"

/** Contact details as one line of plain text pieces, for both renderers. */
export function contactParts(header: ResumeHeader): string[] {
  return [
    header.email,
    header.phone,
    header.location,
    ...header.links.map((l) => displayUrl(l.url)),
  ]
    .map((p) => p.trim())
    .filter(Boolean)
}

/** "https://www.example.com/me/" → "example.com/me". ATS parsers read the plain text. */
export function displayUrl(url: string): string {
  return url
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/$/, "")
}

/** "Acme · Vancouver" */
export function entrySubtitle(entry: ResumeEntry): string {
  return [entry.organization, entry.location].map((p) => p.trim()).filter(Boolean).join(" · ")
}

/** "Product Designer, Field of study" etc. */
export function entryHeading(entry: ResumeEntry): string {
  return [entry.title, entry.detail].map((p) => p.trim()).filter(Boolean).join(", ")
}

/** Only web links become clickable; anything else prints as text. */
export function safeHref(url: string): string | null {
  const trimmed = url.trim()
  return /^https?:\/\/[^\s]+$/i.test(trimmed) ? trimmed : null
}
