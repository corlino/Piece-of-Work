/** Date columns arrive as YYYY-MM-DD strings; treat them as local calendar dates. */
export function parseDate(value: string): Date {
  const [y, m, d] = value.split("-").map(Number)
  return new Date(y, m - 1, d)
}

export function todayIso(now = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const d = String(now.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

const dateFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" })
const dateTimeFormat = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
})

export function formatDate(value: string | null | undefined): string {
  return value ? dateFormat.format(parseDate(value)) : ""
}

export function formatDateTime(value: string): string {
  return dateTimeFormat.format(new Date(value))
}

/** Whole days from today to `value` (negative when past). */
export function daysUntil(value: string, now = new Date()): number {
  const today = parseDate(todayIso(now))
  return Math.round((parseDate(value).getTime() - today.getTime()) / 86_400_000)
}

/**
 * Card reminder for an application deadline (PRD 3.4): only shown while the
 * job hasn't been applied to and the deadline is within two weeks.
 */
export function deadlineReminder(
  job: { deadline: string | null; status: string },
  now = new Date(),
): { label: string; urgent: boolean } | null {
  if (!job.deadline || job.status !== "interested") return null
  const days = daysUntil(job.deadline, now)
  if (days > 14) return null
  if (days < 0) return { label: `Deadline passed ${formatDate(job.deadline)}`, urgent: true }
  if (days === 0) return { label: "Deadline today", urgent: true }
  if (days === 1) return { label: "Deadline tomorrow", urgent: true }
  return { label: `Deadline in ${days} days`, urgent: days <= 3 }
}
