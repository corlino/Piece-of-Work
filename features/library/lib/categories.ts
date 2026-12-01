import type { LibraryCategory, LibraryItemKind } from "./types"

/** Library tabs (style guide 8.2). Skills live in their own table. */
export type LibraryTab = "experience" | "skills" | "education" | "certifications" | "additional"

export const TABS: { value: LibraryTab; label: string; glyph: string }[] = [
  { value: "experience", label: "Experience", glyph: "EX" },
  { value: "skills", label: "Skills", glyph: "SK" },
  { value: "education", label: "Education", glyph: "ED" },
  { value: "certifications", label: "Certifications", glyph: "CE" },
  { value: "additional", label: "Additional", glyph: "AD" },
]

export function isLibraryTab(value: unknown): value is LibraryTab {
  return TABS.some((t) => t.value === value)
}

/** Categories grouped under "Additional information" (PRD 4.2 E). */
export const ADDITIONAL_CATEGORIES: LibraryCategory[] = [
  "summary",
  "project",
  "volunteer",
  "publication",
  "award",
  "language",
  "other",
]

export function tabFor(category: LibraryCategory): Exclude<LibraryTab, "skills"> {
  if (category === "experience") return "experience"
  if (category === "education") return "education"
  if (category === "certification") return "certifications"
  return "additional"
}

export function isLibraryCategory(value: unknown): value is LibraryCategory {
  return typeof value === "string" && value in CATEGORY
}

export const ITEM_KIND_LABEL: Record<LibraryItemKind, { one: string; plural: string; heading: string }> = {
  responsibility: { one: "responsibility", plural: "responsibilities", heading: "Responsibilities" },
  achievement: { one: "achievement", plural: "achievements", heading: "Achievements" },
  coursework: { one: "course", plural: "courses", heading: "Relevant coursework" },
  bullet: { one: "point", plural: "points", heading: "Key points" },
}

/** "responsibilities and achievements" */
export function itemKindsPhrase(kinds: LibraryItemKind[]): string {
  return kinds.map((k) => ITEM_KIND_LABEL[k].plural).join(" and ")
}

type DateMode = "range" | "single" | "none"

/** What the entry form asks for in each category (PRD 4.2 A–E). */
export type CategoryConfig = {
  label: string
  /** Shown in "Add …" buttons and headings. */
  noun: string
  title: string
  titlePlaceholder?: string
  organization?: string
  location?: boolean
  employmentType?: boolean
  dates: DateMode
  startLabel?: string
  endLabel?: string
  /** Label for the "still doing this" checkbox; omit to hide it. */
  current?: string
  description?: string
  tools?: boolean
  fieldOfStudy?: boolean
  credentialUrl?: boolean
  url?: string
  level?: boolean
  /** Separately selectable items this category holds. */
  itemKinds: LibraryItemKind[]
  /** Skills can be linked to this kind of entry. */
  skills?: boolean
}

export const CATEGORY: Record<LibraryCategory, CategoryConfig> = {
  experience: {
    label: "Professional experience",
    noun: "experience",
    title: "Job title",
    organization: "Company",
    location: true,
    employmentType: true,
    dates: "range",
    startLabel: "Start date",
    endLabel: "End date",
    current: "I work here now",
    description: "Role description",
    tools: true,
    itemKinds: ["responsibility", "achievement"],
    skills: true,
  },
  education: {
    label: "Education",
    noun: "education",
    title: "Degree or qualification",
    organization: "Institution",
    location: true,
    fieldOfStudy: true,
    dates: "range",
    startLabel: "Start date",
    endLabel: "Graduation date",
    current: "I'm still studying",
    itemKinds: ["coursework", "achievement"],
    skills: true,
  },
  certification: {
    label: "Certification",
    noun: "certification",
    title: "Certification name",
    organization: "Issuing organization",
    dates: "range",
    startLabel: "Date obtained",
    endLabel: "Expiry date",
    credentialUrl: true,
    itemKinds: [],
    skills: true,
  },
  summary: {
    label: "Professional summary",
    noun: "summary",
    title: "Label",
    titlePlaceholder: "e.g. Product design summary",
    dates: "none",
    description: "Summary",
    itemKinds: [],
  },
  project: {
    label: "Project",
    noun: "project",
    title: "Project name",
    organization: "Client or organization",
    dates: "range",
    startLabel: "Start date",
    endLabel: "End date",
    current: "Ongoing",
    description: "Description",
    tools: true,
    url: "Project link",
    itemKinds: ["bullet"],
    skills: true,
  },
  volunteer: {
    label: "Volunteer experience",
    noun: "volunteer role",
    title: "Role",
    organization: "Organization",
    location: true,
    dates: "range",
    startLabel: "Start date",
    endLabel: "End date",
    current: "I volunteer here now",
    description: "Description",
    itemKinds: ["bullet"],
    skills: true,
  },
  publication: {
    label: "Publication",
    noun: "publication",
    title: "Title",
    organization: "Publisher",
    dates: "single",
    startLabel: "Date published",
    url: "Link",
    description: "Description",
    itemKinds: [],
  },
  award: {
    label: "Award",
    noun: "award",
    title: "Award",
    organization: "Awarded by",
    dates: "single",
    startLabel: "Date received",
    description: "Description",
    itemKinds: [],
  },
  language: {
    label: "Language",
    noun: "language",
    title: "Language",
    level: true,
    dates: "none",
    itemKinds: [],
  },
  other: {
    label: "Other qualification",
    noun: "qualification",
    title: "Title",
    organization: "Organization",
    dates: "range",
    startLabel: "Start date",
    endLabel: "End date",
    description: "Description",
    itemKinds: ["bullet"],
  },
}

/** Default category for each tab's "Add" button. */
export const TAB_DEFAULT_CATEGORY: Record<Exclude<LibraryTab, "skills">, LibraryCategory> = {
  experience: "experience",
  education: "education",
  certifications: "certification",
  additional: "summary",
}

export const PROFICIENCY: { value: number; label: string }[] = [
  { value: 1, label: "Beginner" },
  { value: 2, label: "Developing" },
  { value: 3, label: "Proficient" },
  { value: 4, label: "Advanced" },
  { value: 5, label: "Expert" },
]

export function proficiencyLabel(value: number | null | undefined): string | null {
  return PROFICIENCY.find((p) => p.value === value)?.label ?? null
}
