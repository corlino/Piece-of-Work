import type { Database } from "@/lib/supabase/database.types"

import { clip, DESCRIPTION_LIMIT, htmlToText } from "./text"

type EmploymentType = Database["public"]["Enums"]["employment_type"]

/**
 * Job fields read from a posting when it is added to Interested (PRD 3.8):
 * first the page's schema.org JobPosting data (which job sites publish for
 * search engines), then the posting's own text. Everything may be missing.
 */
export type JobDetails = {
  salary: string | null
  employmentType: EmploymentType | null
  /** YYYY-MM-DD */
  deadline: string | null
  /** YYYY-MM-DD */
  datePosted: string | null
  location: string | null
  remote: boolean
  description: string | null
}

export const NO_DETAILS: JobDetails = {
  salary: null,
  employmentType: null,
  deadline: null,
  datePosted: null,
  location: null,
  remote: false,
  description: null,
}

type Json = Record<string, unknown>
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v)
const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v])
const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null)
const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/,/g, "")) : NaN
  return Number.isFinite(n) && n > 0 ? n : null
}

/** Every JobPosting object in the page's JSON-LD blocks, including inside @graph and arrays. */
export function jobPostings(html: string): Json[] {
  const found: Json[] = []
  const visit = (node: unknown, depth: number) => {
    if (depth > 6) return
    if (Array.isArray(node)) return node.forEach((n) => visit(n, depth + 1))
    if (!isObject(node)) return
    if (asArray(node["@type"]).some((t) => t === "JobPosting")) found.push(node)
    if (node["@graph"]) visit(node["@graph"], depth + 1)
  }
  for (const match of html.matchAll(/<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      visit(JSON.parse(match[1].trim()), 0)
    } catch {
      // A malformed block is skipped; others on the page may be fine.
    }
  }
  return found
}

const SYMBOL: Record<string, string> = { USD: "$", GBP: "£", EUR: "€", CAD: "CA$", AUD: "A$", NZD: "NZ$" }
const PER: Record<string, string> = { YEAR: "a year", MONTH: "a month", WEEK: "a week", DAY: "a day", HOUR: "an hour" }

function money(amount: number, currency: string | null): string {
  const n = amount.toLocaleString("en-US", { maximumFractionDigits: 2 })
  if (!currency) return n
  return SYMBOL[currency.toUpperCase()] ? `${SYMBOL[currency.toUpperCase()]}${n}` : `${currency.toUpperCase()} ${n}`
}

/** schema.org MonetaryAmount → "$133,200–$238,900 a year". */
export function formatBaseSalary(base: unknown): string | null {
  if (!isObject(base)) return null
  const currency = text(base.currency)
  const value = base.value
  let min: number | null = null
  let max: number | null = null
  let unit: string | null = null
  if (isObject(value)) {
    min = num(value.minValue) ?? num(value.value)
    max = num(value.maxValue)
    unit = text(value.unitText)
  } else min = num(value)
  if (min === null && max === null) return null
  const amounts = [...new Set([min, max].filter((n): n is number => n !== null))].map((n) => money(n, currency))
  const per = unit ? PER[unit.toUpperCase()] : null
  return [amounts.join("–"), per].filter(Boolean).join(" ")
}

const SCHEMA_EMPLOYMENT: Record<string, EmploymentType> = {
  FULL_TIME: "full_time",
  PART_TIME: "part_time",
  CONTRACTOR: "contract",
  CONTRACT: "contract",
  TEMPORARY: "temporary",
  INTERN: "internship",
  INTERNSHIP: "internship",
  VOLUNTEER: "other",
  PER_DIEM: "other",
  OTHER: "other",
}

function placeText(place: unknown): string | null {
  if (!isObject(place)) return text(place)
  const address = isObject(place.address) ? place.address : null
  if (!address) return text(place.name)
  const country = isObject(address.addressCountry) ? text(address.addressCountry.name) : text(address.addressCountry)
  const parts = [text(address.addressLocality), text(address.addressRegion), country].filter((p): p is string => Boolean(p))
  return [...new Set(parts)].join(", ") || text(place.name)
}

/** YYYY-MM-DD when the date is today or later; a passed closing date is usually stale markup. */
function futureDate(value: unknown, now: Date): string | null {
  const raw = text(value)
  if (!raw) return null
  const time = Date.parse(raw)
  if (Number.isNaN(time) || time < now.getTime() - 86_400_000) return null
  return new Date(time).toISOString().slice(0, 10)
}

/** YYYY-MM-DD for a date that isn't in the future. */
function pastDate(value: unknown, now: Date): string | null {
  const raw = text(value)
  if (!raw) return null
  const time = Date.parse(raw)
  if (Number.isNaN(time) || time > now.getTime() + 86_400_000) return null
  return new Date(time).toISOString().slice(0, 10)
}

/** The fields a page's JobPosting data gives. */
export function detailsFromHtml(html: string, now = new Date()): JobDetails {
  const posting = jobPostings(html)[0]
  if (!posting) return NO_DETAILS
  const employment = asArray(posting.employmentType)
    .map((t) => (typeof t === "string" ? SCHEMA_EMPLOYMENT[t.toUpperCase().replace(/[\s-]/g, "_")] : undefined))
    .find(Boolean)
  const places = asArray(posting.jobLocation).map(placeText).filter((p): p is string => Boolean(p))
  const description = htmlToText(text(posting.description))
  return {
    salary: formatBaseSalary(posting.baseSalary),
    employmentType: employment ?? null,
    deadline: futureDate(posting.validThrough, now),
    datePosted: pastDate(posting.datePosted, now),
    location: places.length ? [...new Set(places)].join("; ").slice(0, 200) : null,
    remote: asArray(posting.jobLocationType).some((t) => t === "TELECOMMUTE"),
    description: description ? clip(description, DESCRIPTION_LIMIT) : null,
  }
}

const CURRENCY = String.raw`(?:[$£€]|(?:US|CA|A|NZ)\$|USD|GBP|EUR|CAD|AUD|CHF)`
const AMOUNT = String.raw`\d{1,3}(?:[,.]\d{3})*(?:\.\d+)?\s?[kK]?`
const PERIOD = String.raw`(?:\s*(?:per|a|an|\/)\s*(?:year|annum|yr|hour|hr|month|day)|\s*annually|\s*(?:base\s+)?salary)?`
const SALARY_RANGE = new RegExp(
  String.raw`${CURRENCY}\s?${AMOUNT}\s*(?:-|–|—|to)\s*(?:${CURRENCY}\s?)?${AMOUNT}(?:\s?(?:USD|GBP|EUR|CAD|AUD|CHF))?${PERIOD}`,
  "i",
)

/** A pay range written in the posting ("$133,200 - $238,900", "£35k–£42k per year"), as written. */
export function salaryFromText(value: string | null | undefined): string | null {
  if (!value) return null
  for (const match of value.matchAll(new RegExp(SALARY_RANGE, "gi"))) {
    const found = match[0].replace(/\s+/g, " ").trim()
    const digits = found.match(/\d[\d,.]*/g) ?? []
    // Thousands may be grouped with commas or (in Europe) dots.
    const largest = Math.max(...digits.map((d) => Number(d.replace(/[,.](?=\d{3}(?!\d))/g, "").replace(/,/g, ""))))
    // "$5 - $10" is a discount or a fee; an hourly rate says so.
    if (largest >= 1000 || /k\b/i.test(found) || /hour|hr/i.test(found)) return found.slice(0, 200)
  }
  return null
}

const EMPLOYMENT_WORDS: [EmploymentType, RegExp][] = [
  ["internship", /\b(internship|intern|placement year|co-?op)\b/i],
  ["part_time", /\bpart[- ]time\b/i],
  ["contract", /\b(contract(or)? (role|position|basis)|fixed[- ]term|contract to hire)\b/i],
  ["freelance", /\bfreelance\b/i],
  ["temporary", /\b(temporary|maternity cover|parental leave cover)\b/i],
  ["full_time", /\bfull[- ]time\b/i],
]

/** Employment type from the title, or from the description when it names only one. */
export function employmentFromText(title: string, description: string | null | undefined): EmploymentType | null {
  const inTitle = EMPLOYMENT_WORDS.find(([, re]) => re.test(title))
  if (inTitle) return inTitle[0]
  if (!description) return null
  const found = EMPLOYMENT_WORDS.filter(([type, re]) => type !== "internship" && re.test(description))
  return found.length === 1 ? found[0][0] : null
}

/**
 * The job's fields from the inbox posting plus what its page said. The
 * posting's own data comes first; the page fills gaps, and its description
 * replaces a short one (Adzuna's are snippets).
 */
export function combineDetails(
  item: { title: string; location: string | null; remote: boolean; description: string | null; salary: string | null },
  page: JobDetails,
  pageText: string | null,
): JobDetails {
  const own = item.description ?? ""
  const description = page.description && own.length < 1500 && page.description.length > own.length ? page.description : item.description
  const remote = item.remote || page.remote
  const base = item.location ?? page.location
  const location = base ? (remote && !/remote/i.test(base) ? `${base} · Remote` : base) : remote ? "Remote" : null
  return {
    salary: item.salary ?? page.salary ?? salaryFromText(description) ?? salaryFromText(pageText),
    employmentType: page.employmentType ?? employmentFromText(item.title, description),
    deadline: page.deadline,
    datePosted: page.datePosted,
    location: location?.slice(0, 200) ?? null,
    remote,
    description,
  }
}
