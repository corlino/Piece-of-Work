/**
 * Library dates are month precision. They are stored as the first of the
 * month (YYYY-MM-01) and edited as YYYY-MM.
 */

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/

export function isMonth(value: string): boolean {
  return MONTH_RE.test(value)
}

/** "2024-03-01" → "2024-03"; null → "". */
export function toMonth(date: string | null | undefined): string {
  return date ? date.slice(0, 7) : ""
}

/** "2024-03" → "2024-03-01"; "" → null. */
export function fromMonth(month: string): string | null {
  return isMonth(month) ? `${month}-01` : null
}

const monthFormat = new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" })

/** "2024-03-01" → "Mar 2024". */
export function formatMonth(date: string | null | undefined): string {
  if (!date) return ""
  const [y, m] = date.split("-").map(Number)
  return monthFormat.format(new Date(Date.UTC(y, m - 1, 1)))
}

/** "Mar 2021 – Present", "Mar 2021 – Jun 2023", "Jun 2023", or "". */
export function formatRange(entry: {
  start_date: string | null
  end_date: string | null
  is_current: boolean
}): string {
  const start = formatMonth(entry.start_date)
  const end = entry.is_current ? "Present" : formatMonth(entry.end_date)
  if (start && end) return start === end ? start : `${start} – ${end}`
  return start || end
}
