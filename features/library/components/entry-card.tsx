import Link from "next/link"
import { CalendarIcon, MapPinIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { EMPLOYMENT_LABEL } from "@/features/jobs/lib/stages"

import { CATEGORY, ITEM_KIND_LABEL, tabFor } from "../lib/categories"
import { formatRange } from "../lib/dates"
import { readDetails } from "../lib/schema"
import type { LibraryEntry } from "../lib/types"

/**
 * One library entry (style guide 7.3, 8.2). The title link covers the card
 * and opens the entry for editing.
 */
export function EntryCard({ entry, skillNames }: { entry: LibraryEntry; skillNames: Map<string, string> }) {
  const config = CATEGORY[entry.category]
  const d = readDetails(entry.details)
  const range = formatRange(entry)
  const counts = config.itemKinds
    .map((kind) => ({ kind, n: entry.library_items.filter((i) => i.kind === kind).length }))
    .filter((c) => c.n > 0)
  const skills = entry.skill_links.map((l) => skillNames.get(l.skill_id)).filter((n): n is string => Boolean(n))
  const subtitle = [entry.organization, d.field_of_study, d.level].filter(Boolean).join(" · ")

  return (
    <article className="relative flex w-full flex-col gap-3 border-2 border-pow-black bg-pow-white p-5 transition-[box-shadow,translate] focus-within:shadow-brutal hover:-translate-x-px hover:-translate-y-px hover:shadow-brutal">
      <div className="flex flex-col gap-1">
        {tabFor(entry.category) === "additional" && (
          <p className="text-xs font-extrabold tracking-widest uppercase">{config.label}</p>
        )}
        <h3 className="text-lg leading-snug font-extrabold">
          <Link
            href={`/library/${entry.id}`}
            className="outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline focus-visible:decoration-2 focus-visible:underline-offset-4"
          >
            {entry.title}
          </Link>
        </h3>
        {subtitle && <p className="text-sm font-semibold">{subtitle}</p>}
      </div>

      {(range || entry.location || entry.employment_type) && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-pow-dark-grey">
          {range && (
            <span className="flex items-center gap-1.5">
              <CalendarIcon aria-hidden className="size-3.5" />
              {range}
            </span>
          )}
          {entry.location && (
            <span className="flex items-center gap-1.5">
              <MapPinIcon aria-hidden className="size-3.5" />
              {entry.location}
            </span>
          )}
          {entry.employment_type && <span>{EMPLOYMENT_LABEL[entry.employment_type]}</span>}
        </div>
      )}

      {d.description && <p className="line-clamp-3 text-sm font-medium whitespace-pre-line">{d.description}</p>}

      {counts.length > 0 && (
        <p className="text-sm font-bold">
          {counts.map((c) => `${c.n} ${c.n === 1 ? ITEM_KIND_LABEL[c.kind].one : ITEM_KIND_LABEL[c.kind].plural}`).join(" · ")}
        </p>
      )}

      {skills.length > 0 && (
        <ul aria-label="Linked skills" className="flex flex-wrap gap-2">
          {skills.map((name) => (
            <li key={name}>
              <Badge variant="outline">{name}</Badge>
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}
