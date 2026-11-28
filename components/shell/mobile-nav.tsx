"use client"

import { Suspense } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "cn"

import { isActive, navGroups, settingsItem } from "./nav-items"
import { Wordmark } from "./wordmark"

/** Compact top bar for small screens (style guide 6.3). */
export function MobileTopBar() {
  return (
    <header className="sticky top-0 z-40 flex h-14 items-center border-b-3 border-pow-black bg-pow-white px-4 md:hidden">
      <Wordmark compact />
    </header>
  )
}

/** Bottom bar: primary destinations first, 44px+ targets. */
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

function MobileBottomNavView({ pathname }: { pathname: string }) {
  const items = [
    ...navGroups.flatMap((g) => g.items).filter((i) => !i.comingSoon),
    settingsItem,
  ]

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t-3 border-pow-black bg-pow-white pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid grid-cols-4">
        {items.map((item) => {
          const Icon = item.icon
          const active = isActive(pathname, item.href)
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-bold tracking-wide uppercase outline-offset-[-4px]",
                  active && "bg-pow-red"
                )}
              >
                <Icon className="size-6" aria-hidden />
                {item.shortLabel}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
