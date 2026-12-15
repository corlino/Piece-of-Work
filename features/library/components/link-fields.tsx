"use client"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { safeHref } from "@/features/resumes/template/contact"

import { DEFAULT_LINK_LABEL, LINK_LABEL_SUGGESTIONS, MAX_LINK, MAX_LINK_LABEL } from "../lib/links"

/** The problem with a typed link, or null when it's blank or a web address. */
export function linkError(link: string): string | null {
  return link.trim() && !safeHref(link) ? "Enter a web address, like colinoneill.design/case-study." : null
}

/**
 * Link and label for a point (library or resume): the label shows at the end
 * of the bullet and links to the address.
 */
export function LinkFields({
  id,
  link,
  label,
  onLink,
  onLabel,
  showError,
}: {
  id: string
  link: string
  label: string
  onLink: (value: string) => void
  onLabel: (value: string) => void
  /** Show the address problem (once the person tries to save). */
  showError: boolean
}) {
  const error = showError ? linkError(link) : null
  return (
    <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={`${id}-link`}>Link (optional)</Label>
        <Input
          id={`${id}-link`}
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          maxLength={MAX_LINK}
          value={link}
          placeholder="colinoneill.design/case-study"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-link-error` : undefined}
          onChange={(e) => onLink(e.target.value)}
        />
        {error && (
          <p id={`${id}-link-error`} className="flex items-start gap-2 text-sm font-bold">
            <span aria-hidden className="mt-1 inline-block size-2.5 shrink-0 bg-pow-red" />
            {error}
          </p>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={`${id}-label`}>Label</Label>
        <Input
          id={`${id}-label`}
          list={`${id}-labels`}
          autoComplete="off"
          maxLength={MAX_LINK_LABEL}
          value={label}
          placeholder={DEFAULT_LINK_LABEL}
          aria-describedby={`${id}-label-hint`}
          onChange={(e) => onLabel(e.target.value)}
        />
        <datalist id={`${id}-labels`}>
          {LINK_LABEL_SUGGESTIONS.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
        <p id={`${id}-label-hint`} className="text-xs font-semibold text-pow-muted">
          Shown at the end of the point, e.g. Case study or Demo.
        </p>
      </div>
    </div>
  )
}

/** The label as a link, after a point's text, in the app (not the PDF). */
export function PointLink({ link, label }: { link: string | null | undefined; label: string }) {
  const href = link ? safeHref(link) : null
  if (!link?.trim()) return null
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" className="font-bold underline decoration-2 underline-offset-4 hover:decoration-pow-red">
      {label}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  ) : (
    <span className="font-bold">{label}</span>
  )
}
