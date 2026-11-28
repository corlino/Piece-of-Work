import type { Database } from "@/lib/supabase/database.types"

type Tables = Database["public"]["Tables"]

export type Job = Tables["jobs"]["Row"]
export type JobInsert = Tables["jobs"]["Insert"]
export type JobUpdate = Tables["jobs"]["Update"]
export type JobNote = Tables["job_notes"]["Row"]
export type JobContact = Tables["job_contacts"]["Row"]
export type JobEvent = Tables["job_events"]["Row"]
export type JobStatus = Database["public"]["Enums"]["job_status"]
export type EmploymentType = Database["public"]["Enums"]["employment_type"]
export type JobNoteKind = Database["public"]["Enums"]["job_note_kind"]
