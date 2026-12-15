import { linkLabel } from "@/features/library/lib/links"

import type { ResumeBlock, ResumeEntry, ResumeHeader, SectionType } from "../lib/snapshot"

/** A piece of text that may be a link. `href` is null for plain text. */
export type TextPart = { text: string; href: string | null }

/**
 * Contact details as one line of pieces, for both renderers. Links show their
 * readable address (what ATS parsers read) and are clickable.
 */
export function contactParts(header: ResumeHeader): TextPart[] {
  const email = header.email.trim()
  const parts: TextPart[] = [
    { text: email, href: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? `mailto:${email}` : null },
    { text: header.phone.trim(), href: null },
    { text: header.location.trim(), href: null },
    ...header.links.map((l) => ({ text: displayUrl(l.url), href: safeHref(l.url) })),
  ]
  return parts.filter((p) => p.text)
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

/**
 * Only web links become clickable; anything else prints as text. An address
 * typed without a scheme ("example.com/me") gets https://.
 */
export function safeHref(url: string): string | null {
  const trimmed = url.trim()
  if (/^https?:\/\/[^\s]+$/i.test(trimmed)) return trimmed
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return null
  return /^[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(trimmed) ? `https://${trimmed}` : null
}

/**
 * Sections whose entry link is a short clickable word after the title
 * ("Project – Demo") instead of the address on its own line.
 */
const LINK_LABELS: Partial<Record<SectionType, string>> = { projects: "Demo", certifications: "Credential" }

/** The word to show for an entry's link after its title, or null to show the address on its own line. */
export function titleLink(type: SectionType, entry: ResumeEntry): { label: string; href: string } | null {
  const label = LINK_LABELS[type]
  const href = safeHref(entry.link)
  return label && href ? { label, href } : null
}

/** A point's link as printed after its text: its label ("Case study"; "Link" when blank), clickable. Only web addresses count. */
export function pointLink(block: Pick<ResumeBlock, "link" | "linkLabel">): { label: string; href: string } | null {
  const href = block.link ? safeHref(block.link) : null
  return href ? { label: linkLabel(block.linkLabel), href } : null
}
