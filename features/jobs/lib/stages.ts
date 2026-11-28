import type { EmploymentType, JobStatus } from "./types"

/** Board columns in PRD order (3.2). */
export const STAGES: { status: JobStatus; label: string }[] = [
  { status: "interested", label: "Interested" },
  { status: "applied", label: "Applied" },
  { status: "interview", label: "Interview" },
  { status: "rejected", label: "Rejected" },
  { status: "offered", label: "Offered" },
]

export const STATUS_LABEL: Record<JobStatus, string> = Object.fromEntries(
  STAGES.map((s) => [s.status, s.label]),
) as Record<JobStatus, string>

export function isJobStatus(value: unknown): value is JobStatus {
  return typeof value === "string" && value in STATUS_LABEL
}

/** Badge variant per status (style guide 7.4). */
export const STATUS_BADGE: Record<JobStatus, "default" | "solid" | "outline"> = {
  interested: "outline",
  applied: "outline",
  interview: "default",
  rejected: "solid",
  offered: "solid",
}

export const EMPLOYMENT_TYPES: { value: EmploymentType; label: string }[] = [
  { value: "full_time", label: "Full-time" },
  { value: "part_time", label: "Part-time" },
  { value: "contract", label: "Contract" },
  { value: "temporary", label: "Temporary" },
  { value: "internship", label: "Internship" },
  { value: "freelance", label: "Freelance" },
  { value: "other", label: "Other" },
]

export const EMPLOYMENT_LABEL = Object.fromEntries(EMPLOYMENT_TYPES.map((t) => [t.value, t.label])) as Record<
  EmploymentType,
  string
>

/** Statuses that mean the application has been sent. */
const APPLIED_OR_LATER: JobStatus[] = ["applied", "interview", "offered"]

/**
 * Fields to set alongside a status change: moving a job to Applied or later
 * fills in the applied date if it was blank.
 */
export function statusChangeExtras(
  job: { status: JobStatus; date_applied: string | null },
  next: JobStatus,
  today: string,
): { date_applied?: string } {
  if (job.status === next || job.date_applied) return {}
  return APPLIED_OR_LATER.includes(next) ? { date_applied: today } : {}
}
