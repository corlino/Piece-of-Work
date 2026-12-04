import { EyeIcon, MailIcon, SettingsIcon, SoupIcon, SquareKanbanIcon, type LucideIcon } from "lucide-react"

export type NavItem = {
  href: string
  /** The feature's name. */
  label: string
  icon: LucideIcon
  comingSoon?: boolean
}

/** The four features, in the order they appear everywhere. */
export const features: NavItem[] = [
  { href: "/jobs", label: "Job Watch", icon: SquareKanbanIcon },
  { href: "/library", label: "Panopticon", icon: EyeIcon },
  { href: "/resumes", label: "Resume Soup", icon: SoupIcon },
  { href: "/letters", label: "Manifestos", icon: MailIcon },
]

export const settingsItem: NavItem = {
  href: "/settings",
  label: "Settings",
  icon: SettingsIcon,
}

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`)
}
