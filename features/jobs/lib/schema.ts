import { z } from "zod"

import type { JobInsert } from "./types"

const optionalText = z
  .string()
  .trim()
  .transform((v) => v || null)

const optionalDate = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Use a valid date.")
  .transform((v) => v || null)

/**
 * Job form (PRD 3.3). Required: title, company, description, posting URL and
 * status. Everything else may be left blank so a job can be added quickly.
 */
export const jobFormSchema = z.object({
  title: z.string().trim().min(1, "Enter the job title.").max(200, "Keep the title under 200 characters."),
  company: z
    .string()
    .trim()
    .min(1, "Enter the company name.")
    .max(200, "Keep the company under 200 characters."),
  description: z.string().trim().min(1, "Paste the job description."),
  posting_url: z
    .string()
    .trim()
    .min(1, "Add the link to the job posting.")
    .refine((v) => {
      try {
        const url = new URL(v)
        return url.protocol === "https:" || url.protocol === "http:"
      } catch {
        return false
      }
    }, "Enter a full link starting with https://"),
  status: z.enum(["interested", "applied", "interview", "rejected", "offered"]),
  location: optionalText,
  salary_range: optionalText,
  employment_type: z
    .enum(["", "full_time", "part_time", "contract", "temporary", "internship", "freelance", "other"])
    .transform((v) => v || null),
  date_posted: optionalDate,
  date_discovered: optionalDate,
  deadline: optionalDate,
  date_applied: optionalDate,
})

/** What the form fields hold (all strings). */
export type JobFormValues = z.input<typeof jobFormSchema>
/** What gets saved. */
export type JobFormOutput = z.output<typeof jobFormSchema>

export function emptyJobForm(today: string): JobFormValues {
  return {
    title: "",
    company: "",
    description: "",
    posting_url: "",
    status: "interested",
    location: "",
    salary_range: "",
    employment_type: "",
    date_posted: "",
    date_discovered: today,
    deadline: "",
    date_applied: "",
  }
}

export function jobToForm(job: Omit<JobInsert, "id">): JobFormValues {
  return {
    title: job.title,
    company: job.company,
    description: job.description ?? "",
    posting_url: job.posting_url ?? "",
    status: job.status ?? "interested",
    location: job.location ?? "",
    salary_range: job.salary_range ?? "",
    employment_type: job.employment_type ?? "",
    date_posted: job.date_posted ?? "",
    date_discovered: job.date_discovered ?? "",
    deadline: job.deadline ?? "",
    date_applied: job.date_applied ?? "",
  }
}

export const noteSchema = z.object({
  kind: z.enum(["note", "interview"]),
  body: z.string().trim().min(1, "Write something first.").max(10_000),
})

export const contactSchema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(200),
  role: optionalText,
  email: z
    .string()
    .trim()
    .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email address.")
    .transform((v) => v || null),
  phone: optionalText,
})
