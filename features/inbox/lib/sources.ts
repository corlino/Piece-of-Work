import { z } from "zod"

import { salaryFromText } from "./details"
import { clip, DESCRIPTION_LIMIT, htmlToText } from "./text"
import type { InboxBoard, Posting } from "./types"

/**
 * Each source's public JSON, read into one Posting shape (PRD 3.8). Feeds
 * change without notice, so every field is optional here and a posting
 * missing a title or link is skipped rather than failing the whole source.
 */

const str = z.string().nullish()
const isoDate = (value: unknown): string | null => {
  if (typeof value === "number" && Number.isFinite(value)) return new Date(value).toISOString()
  if (typeof value !== "string" || !value) return null
  const time = Date.parse(value)
  return Number.isNaN(time) ? null : new Date(time).toISOString()
}
const httpUrl = (value: string | null | undefined) => (value && /^https?:\/\//i.test(value) ? value : null)
const description = (text: string) => (text ? clip(text, DESCRIPTION_LIMIT) : null)
const REMOTE = /\bremote\b|\banywhere\b/i

function list<T>(schema: z.ZodType<T>, items: unknown): T[] {
  if (!Array.isArray(items)) return []
  return items.flatMap((item) => {
    const parsed = schema.safeParse(item)
    return parsed.success ? [parsed.data] : []
  })
}

function posting(p: Omit<Posting, "url" | "title" | "company"> & { url: string | null | undefined; title: string | null | undefined; company: string | null | undefined }): Posting[] {
  const url = httpUrl(p.url)
  const title = p.title?.trim()
  const company = p.company?.trim()
  if (!url || !title || !company || !p.externalId) return []
  // Many boards write the pay range only in the description.
  return [{ ...p, url, title, company, location: p.location?.trim() || null, salary: p.salary ?? salaryFromText(p.description) }]
}

const greenhouseJob = z.object({
  id: z.union([z.number(), z.string()]),
  title: str,
  absolute_url: str,
  location: z.object({ name: str }).nullish(),
  updated_at: str,
  first_published: str,
  content: str,
})

/** GET boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=true */
export function fromGreenhouse(json: unknown, company: string): Posting[] {
  const jobs = list(greenhouseJob, (json as { jobs?: unknown })?.jobs)
  return jobs.flatMap((j) => {
    const location = j.location?.name ?? null
    return posting({
      source: "greenhouse",
      externalId: String(j.id),
      url: j.absolute_url,
      title: j.title,
      company,
      location,
      remote: REMOTE.test(location ?? ""),
      postedAt: isoDate(j.first_published) ?? isoDate(j.updated_at),
      description: description(htmlToText(j.content)),
      salary: null,
    })
  })
}

const leverJob = z.object({
  id: z.string(),
  text: str,
  hostedUrl: str,
  categories: z.object({ location: str }).nullish(),
  workplaceType: str,
  createdAt: z.number().nullish(),
  descriptionPlain: str,
  additionalPlain: str,
  lists: z.array(z.object({ text: str, content: str })).nullish(),
  salaryRange: z.object({ min: z.number().nullish(), max: z.number().nullish(), currency: str, interval: str }).nullish(),
  salaryDescriptionPlain: str,
})

function leverSalary(range: z.infer<typeof leverJob>["salaryRange"], plain: string | null | undefined): string | null {
  if (range?.min || range?.max) {
    const amount = [range.min, range.max].filter((n): n is number => typeof n === "number").map((n) => n.toLocaleString("en-US")).join("–")
    const interval = range.interval ? ` ${range.interval.replace(/-/g, " ")}` : ""
    return `${range.currency ? `${range.currency} ` : ""}${amount}${interval}`
  }
  return plain?.trim() || null
}

/** GET api.lever.co/v0/postings/{slug}?mode=json (a bare array). */
export function fromLever(json: unknown, company: string): Posting[] {
  return list(leverJob, json).flatMap((j) => {
    const location = j.categories?.location ?? null
    const lists = (j.lists ?? []).map((l) => `${l.text ?? ""}\n${htmlToText(l.content)}`).join("\n\n")
    return posting({
      source: "lever",
      externalId: j.id,
      url: j.hostedUrl,
      title: j.text,
      company,
      location,
      remote: j.workplaceType === "remote" || REMOTE.test(location ?? ""),
      postedAt: isoDate(j.createdAt),
      description: description([j.descriptionPlain, lists, j.additionalPlain].filter(Boolean).join("\n\n").trim()),
      salary: leverSalary(j.salaryRange, j.salaryDescriptionPlain),
    })
  })
}

const ashbyJob = z.object({
  id: str,
  title: str,
  location: str,
  isRemote: z.boolean().nullish(),
  workplaceType: str,
  isListed: z.boolean().nullish(),
  publishedAt: str,
  jobUrl: str,
  descriptionPlain: str,
  descriptionHtml: str,
  compensation: z
    .object({ scrapeableCompensationSalarySummary: str, compensationTierSummary: str })
    .nullish(),
})

/** GET api.ashbyhq.com/posting-api/job-board/{slug}?includeCompensation=true */
export function fromAshby(json: unknown, company: string): Posting[] {
  return list(ashbyJob, (json as { jobs?: unknown })?.jobs).flatMap((j) => {
    if (j.isListed === false) return []
    const text = j.descriptionPlain?.trim() || htmlToText(j.descriptionHtml)
    return posting({
      source: "ashby",
      // The id isn't documented, so the posting's own address stands in.
      externalId: j.id || j.jobUrl || "",
      url: j.jobUrl,
      title: j.title,
      company,
      location: j.location ?? null,
      remote: j.workplaceType === "Remote" || (j.isRemote === true && j.workplaceType !== "Hybrid"),
      postedAt: isoDate(j.publishedAt),
      description: description(text),
      salary: j.compensation?.scrapeableCompensationSalarySummary || j.compensation?.compensationTierSummary || null,
    })
  })
}

const adzunaJob = z.object({
  id: z.union([z.string(), z.number()]),
  title: str,
  redirect_url: str,
  company: z.object({ display_name: str }).nullish(),
  location: z.object({ display_name: str }).nullish(),
  created: str,
  description: str,
  salary_min: z.number().nullish(),
  salary_max: z.number().nullish(),
  salary_is_predicted: z.union([z.string(), z.number(), z.boolean()]).nullish(),
})

/** GET api.adzuna.com/v1/api/jobs/{country}/search/1 — descriptions are snippets. */
export function fromAdzuna(json: unknown): Posting[] {
  return list(adzunaJob, (json as { results?: unknown })?.results).flatMap((j) => {
    const predicted = j.salary_is_predicted === "1" || j.salary_is_predicted === 1 || j.salary_is_predicted === true
    const amounts = [j.salary_min, j.salary_max].filter((n): n is number => typeof n === "number" && n > 0)
    const salary = !predicted && amounts.length ? [...new Set(amounts.map((n) => Math.round(n).toLocaleString("en-US")))].join("–") : null
    const location = j.location?.display_name ?? null
    const text = htmlToText(j.description)
    return posting({
      source: "adzuna",
      externalId: String(j.id),
      url: j.redirect_url,
      // Adzuna marks search matches with <strong>.
      title: j.title ? htmlToText(j.title) : j.title,
      company: j.company?.display_name,
      location,
      remote: REMOTE.test(`${location ?? ""} ${j.title ?? ""} ${text.slice(0, 300)}`),
      postedAt: isoDate(j.created),
      description: description(text),
      salary,
    })
  })
}

const remotiveJob = z.object({
  id: z.union([z.number(), z.string()]),
  url: str,
  title: str,
  company_name: str,
  publication_date: str,
  candidate_required_location: str,
  salary: str,
  description: str,
})

/** GET remotive.com/api/remote-jobs?category=design — every job is remote. */
export function fromRemotive(json: unknown): Posting[] {
  return list(remotiveJob, (json as { jobs?: unknown })?.jobs).flatMap((j) =>
    posting({
      source: "remotive",
      externalId: String(j.id),
      url: j.url,
      title: j.title,
      company: j.company_name,
      location: j.candidate_required_location ?? null,
      remote: true,
      postedAt: isoDate(j.publication_date),
      description: description(htmlToText(j.description)),
      salary: j.salary?.trim() || null,
    }),
  )
}

export const PARSE_BOARD: Record<InboxBoard, (json: unknown, company: string) => Posting[]> = {
  greenhouse: fromGreenhouse,
  lever: fromLever,
  ashby: fromAshby,
}

export function boardUrl(board: InboxBoard, slug: string): string {
  const s = encodeURIComponent(slug)
  if (board === "greenhouse") return `https://boards-api.greenhouse.io/v1/boards/${s}/jobs?content=true`
  if (board === "lever") return `https://api.lever.co/v0/postings/${s}?mode=json`
  return `https://api.ashbyhq.com/posting-api/job-board/${s}?includeCompensation=true`
}

export function adzunaUrl({
  country,
  appId,
  appKey,
  what,
  where,
  maxDaysOld,
}: {
  country: string
  appId: string
  appKey: string
  what: string
  where: string | null
  maxDaysOld: number
}): string {
  const params = new URLSearchParams({
    app_id: appId,
    app_key: appKey,
    what,
    results_per_page: "50",
    max_days_old: String(maxDaysOld),
    sort_by: "date",
    "content-type": "application/json",
  })
  if (where) params.set("where", where)
  return `https://api.adzuna.com/v1/api/jobs/${encodeURIComponent(country)}/search/1?${params}`
}

export const REMOTIVE_URL = "https://remotive.com/api/remote-jobs?category=design&limit=200"
