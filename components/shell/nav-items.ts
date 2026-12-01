import { EyeIcon, MailIcon, SettingsIcon, SoupIcon, SquareKanbanIcon, type LucideIcon } from "lucide-react"

export type NavItem = {
  href: string
  /** The feature's name. */
  label: string
  /** What it is, in plain words, under the name in the sidebar. */
  description?: string
  icon: LucideIcon
  comingSoon?: boolean
}

/** The four features, in the order they appear everywhere. */
export const features: NavItem[] = [
  { href: "/jobs", label: "Job Watch", description: "Job board", icon: SquareKanbanIcon },
  { href: "/library", label: "Panopticon", description: "Master library", icon: EyeIcon },
  { href: "/resumes", label: "Resume Soup", description: "Resumes and AI", icon: SoupIcon },
  { href: "/letters", label: "Better Letter", description: "Cover letters", icon: MailIcon, comingSoon: true },
]

export const settingsItem: NavItem = {
  href: "/settings",
  label: "Settings",
  icon: SettingsIcon,
}

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`)
}
