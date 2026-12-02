import type { Database } from "@/lib/supabase/database.types"

type Tables = Database["public"]["Tables"]
type Enums = Database["public"]["Enums"]

export type InboxSettings = Tables["inbox_settings"]["Row"]
export type InboxSettingsUpdate = Tables["inbox_settings"]["Update"]
export type InboxCompany = Tables["inbox_companies"]["Row"]
export type InboxItem = Tables["inbox_items"]["Row"]
export type InboxBoard = Enums["inbox_board"]
export type InboxLevel = Enums["inbox_level"]

export const SOURCES = ["greenhouse", "lever", "ashby", "adzuna", "remotive"] as const
export type InboxSource = (typeof SOURCES)[number]

export const SOURCE_LABEL: Record<InboxSource, string> = {
  greenhouse: "Greenhouse",
  lever: "Lever",
  ashby: "Ashby",
  adzuna: "Adzuna",
  remotive: "Remotive",
}

export const BOARDS = ["greenhouse", "lever", "ashby"] as const satisfies readonly InboxBoard[]

/** Where the company's name appears in each board's address, for the watchlist form. */
export const BOARD_URL: Record<InboxBoard, string> = {
  greenhouse: "job-boards.greenhouse.io/",
  lever: "jobs.lever.co/",
  ashby: "jobs.ashbyhq.com/",
}

export const LEVELS = ["intern", "associate", "mid", "senior", "unknown"] as const satisfies readonly InboxLevel[]

export const LEVEL_LABEL: Record<InboxLevel, string> = {
  intern: "Intern",
  associate: "Associate / junior",
  mid: "Mid-level",
  senior: "Senior and above",
  unknown: "Level not stated",
}

/** One job posting from any source, before it is stored. */
export type Posting = {
  source: InboxSource
  externalId: string
  url: string
  title: string
  company: string
  location: string | null
  remote: boolean
  /** ISO timestamp, or null when the source doesn't say. */
  postedAt: string | null
  description: string | null
  salary: string | null
}
