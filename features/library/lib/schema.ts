import { z } from "zod"

import { CATEGORY } from "./categories"
import { fromMonth, isMonth, toMonth } from "./dates"
import type { EntryDetails, LibraryCategory, LibraryEntryInsert, LibraryEntryRow } from "./types"

const LIBRARY_CATEGORIES = [
  "experience",
  "education",
  "certification",
  "project",
  "volunteer",
  "publication",
  "award",
  "language",
  "summary",
  "other",
] as const satisfies readonly LibraryCategory[]

const text = (max: number) => z.string().trim().max(max, `Keep this under ${max.toLocaleString("en")} characters.`)

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === "https:" || url.protocol === "http:"
  } catch {
    return false
  }
}

/**
 * One library entry (PRD 4.2). Every category shares this shape; fields a
 * category doesn't use are ignored when saving (see formToEntry).
 */
export const entryFormSchema = z
  .object({
    category: z.enum(LIBRARY_CATEGORIES),
    title: text(200),
    organization: text(200),
    location: text(200),
    employment_type: z.enum(["", "full_time", "part_time", "contract", "temporary", "internship", "freelance", "other"]),
    start: z.string().trim(),
    end: z.string().trim(),
    is_current: z.boolean(),
    description: text(5_000),
    tools: text(1_000),
    field_of_study: text(200),
    credential_url: text(500),
    url: text(500),
    level: text(100),
  })
  .superRefine((v, ctx) => {
    const config = CATEGORY[v.category]
    if (!v.title) {
      ctx.addIssue({ code: "custom", path: ["title"], message: `Enter the ${config.title.toLowerCase()}.` })
    }
    if (v.category === "summary" && !v.description) {
      ctx.addIssue({ code: "custom", path: ["description"], message: "Write your summary." })
    }
    for (const key of ["start", "end"] as const) {
      if (v[key] && !isMonth(v[key])) {
        ctx.addIssue({ code: "custom", path: [key], message: "Choose both a month and a 4-digit year." })
      }
    }
    const hasEnd = config.dates === "range" && !(config.current && v.is_current)
    if (hasEnd && isMonth(v.start) && isMonth(v.end) && v.end < v.start) {
      ctx.addIssue({
        code: "custom",
        path: ["end"],
        message: `${config.endLabel ?? "End date"} can't be before ${(config.startLabel ?? "start date").toLowerCase()}.`,
      })
    }
    for (const key of ["credential_url", "url"] as const) {
      if (v[key] && !isHttpUrl(v[key])) {
        ctx.addIssue({ code: "custom", path: [key], message: "Enter a full link starting with https://" })
      }
    }
  })

export type EntryFormValues = z.input<typeof entryFormSchema>

export function emptyEntryForm(category: LibraryCategory): EntryFormValues {
  return {
    category,
    title: category === "summary" ? "Professional summary" : "",
    organization: "",
    location: "",
    employment_type: "",
    start: "",
    end: "",
    is_current: false,
    description: "",
    tools: "",
    field_of_study: "",
    credential_url: "",
    url: "",
    level: "",
  }
}

export function readDetails(details: unknown): EntryDetails {
  if (!details || typeof details !== "object" || Array.isArray(details)) return {}
  const d = details as Record<string, unknown>
  const str = (k: string) => (typeof d[k] === "string" ? (d[k] as string) : undefined)
  return {
    description: str("description"),
    tools: Array.isArray(d.tools) ? d.tools.filter((t): t is string => typeof t === "string") : undefined,
    field_of_study: str("field_of_study"),
    credential_url: str("credential_url"),
    url: str("url"),
    level: str("level"),
  }
}

export function entryToForm(entry: LibraryEntryRow): EntryFormValues {
  const d = readDetails(entry.details)
  return {
    category: entry.category,
    title: entry.title,
    organization: entry.organization ?? "",
    location: entry.location ?? "",
    employment_type: entry.employment_type ?? "",
    start: toMonth(entry.start_date),
    end: toMonth(entry.end_date),
    is_current: entry.is_current,
    description: d.description ?? "",
    tools: (d.tools ?? []).join(", "),
    field_of_study: d.field_of_study ?? "",
    credential_url: d.credential_url ?? "",
    url: d.url ?? "",
    level: d.level ?? "",
  }
}

/** Split "Figma, Miro,  FigJam" into a clean, de-duplicated list. */
export function parseTools(value: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of value.split(/[,\n]/)) {
    const tool = raw.trim()
    if (tool && !seen.has(tool.toLowerCase())) {
      seen.add(tool.toLowerCase())
      out.push(tool)
    }
  }
  return out
}

/** Turn validated form values into a row, keeping only fields the category uses. */
export function formToEntry(values: EntryFormValues): Omit<LibraryEntryInsert, "user_id"> {
  const v = entryFormSchema.parse(values)
  const c = CATEGORY[v.category]
  const current = Boolean(c.current) && v.is_current

  const details: EntryDetails = {}
  if (c.description && v.description) details.description = v.description
  if (c.tools) {
    const tools = parseTools(v.tools)
    if (tools.length) details.tools = tools
  }
  if (c.fieldOfStudy && v.field_of_study) details.field_of_study = v.field_of_study
  if (c.credentialUrl && v.credential_url) details.credential_url = v.credential_url
  if (c.url && v.url) details.url = v.url
  if (c.level && v.level) details.level = v.level

  return {
    category: v.category,
    title: v.title,
    organization: (c.organization && v.organization) || null,
    location: (c.location && v.location) || null,
    employment_type: (c.employmentType && v.employment_type) || null,
    start_date: c.dates === "none" ? null : fromMonth(v.start),
    end_date: c.dates === "range" && !current ? fromMonth(v.end) : null,
    is_current: current,
    details,
  }
}
