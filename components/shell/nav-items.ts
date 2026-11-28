import {
  BookOpenIcon,
  FileTextIcon,
  SquareKanbanIcon,
  MailIcon,
  SettingsIcon,
  type LucideIcon,
} from "lucide-react"

export type NavItem = {
  href: string
  label: string
  /** Shorter label for the mobile bottom bar. */
  shortLabel: string
  icon: LucideIcon
  comingSoon?: boolean
}

export type NavGroup = {
  label: string
  items: NavItem[]
}

// Style guide 6.1. Dashboard is left out until it is specified.
export const navGroups: NavGroup[] = [
  {
    label: "Job Watch",
    items: [{ href: "/jobs", label: "Board", shortLabel: "Jobs", icon: SquareKanbanIcon }],
  },
  {
    label: "Resume Soup",
    items: [
      { href: "/library", label: "Master Library", shortLabel: "Library", icon: BookOpenIcon },
      { href: "/resumes", label: "Resumes", shortLabel: "Resumes", icon: FileTextIcon },
    ],
  },
  {
    label: "Better Letter",
    items: [
      { href: "/letters", label: "Cover letters", shortLabel: "Letters", icon: MailIcon, comingSoon: true },
    ],
  },
]

export const settingsItem: NavItem = {
  href: "/settings",
  label: "Settings",
  shortLabel: "Settings",
  icon: SettingsIcon,
}

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`)
}
