"use client"

import { Suspense } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "cn"

import { features, isActive, settingsItem } from "./nav-items"
import { Wordmark } from "./wordmark"

/** Compact top bar for small screens (style guide 6.3), with Settings at the right. */
export function MobileTopBar() {
  return (
    // The status bar's height (safe-area-inset-top) is added above the 56px bar when it overlaps.
    <header className="sticky top-0 z-40 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between border-b-3 border-pow-black bg-pow-white pt-[env(safe-area-inset-top)] pr-1 pl-4 md:hidden">
      <Wordmark compact />
      <Suspense fallback={<SettingsLink active={false} />}>
        <SettingsLinkWithPath />
      </Suspense>
    </header>
  )
}

function SettingsLinkWithPath() {
  return <SettingsLink active={isActive(usePathname(), settingsItem.href)} />
}

function SettingsLink({ active }: { active: boolean }) {
  const Icon = settingsItem.icon
  return (
    <Link
      href={settingsItem.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex size-12 items-center justify-center outline-offset-[-4px]",
        active && "bg-pow-red"
      )}
    >
      <Icon className="size-6" aria-hidden />
      <span className="sr-only">{settingsItem.label}</span>
    </Link>
  )
}

/** Bottom bar: the four features, 64px tall targets. */
export function MobileBottomNav() {
  return (
    <Suspense fallback={<MobileBottomNavView pathname="" />}>
      <MobileBottomNavWithPath />
    </Suspense>
  )
}

function MobileBottomNavWithPath() {
  return <MobileBottomNavView pathname={usePathname()} />
}

const itemClass =
  "flex h-16 flex-col items-center justify-center gap-1 px-1 text-center text-[11px] leading-tight font-bold tracking-wide uppercase"

function MobileBottomNavView({ pathname }: { pathname: string }) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t-3 border-pow-black bg-pow-white pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid grid-cols-4">
        {features.map((item) => {
          const Icon = item.icon
          if (item.comingSoon) {
            return (
              <li key={item.href}>
                <span aria-disabled="true" className={cn(itemClass, "text-pow-muted")}>
                  <Icon className="size-6" aria-hidden />
                  <span>
                    {item.label}
                    <span className="sr-only"> (coming soon)</span>
                  </span>
                </span>
              </li>
            )
          }
          const active = isActive(pathname, item.href)
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(itemClass, "outline-offset-[-4px]", active && "bg-pow-red")}
              >
                <Icon className="size-6" aria-hidden />
                {item.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
