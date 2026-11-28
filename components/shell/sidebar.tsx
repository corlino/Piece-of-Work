"use client"

import { Suspense } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { LogOutIcon } from "lucide-react"
import { cn } from "cn"

import { signOut } from "@/lib/auth/actions"

import { isActive, navGroups, settingsItem, type NavItem } from "./nav-items"
import { Wordmark } from "./wordmark"

function SidebarLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const Icon = item.icon

  if (item.comingSoon) {
    return (
      <span
        aria-disabled="true"
        className="flex h-11 items-center gap-3 px-4 text-sm font-semibold text-pow-muted"
      >
        <Icon className="size-5" aria-hidden />
        {item.label}
        <span className="ml-auto border border-pow-muted px-1 text-[10px] font-bold tracking-wide uppercase">
          Soon
        </span>
      </span>
    )
  }

  const active = isActive(pathname, item.href)
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex h-11 items-center gap-3 px-4 text-sm font-semibold outline-offset-[-4px] transition-colors hover:bg-pow-off-white",
        active &&
          "bg-pow-white font-extrabold before:absolute before:inset-y-1 before:left-0 before:w-1.5 before:bg-pow-red"
      )}
    >
      <Icon className="size-5" aria-hidden />
      {item.label}
    </Link>
  )
}

/**
 * The current path is request-time data, so the active highlight streams in
 * inside Suspense; the fallback is the same sidebar with nothing highlighted.
 */
export function Sidebar() {
  return (
    <Suspense fallback={<SidebarView pathname="" />}>
      <SidebarWithPath />
    </Suspense>
  )
}

function SidebarWithPath() {
  return <SidebarView pathname={usePathname()} />
}

function SidebarView({ pathname }: { pathname: string }) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r-3 border-pow-black bg-pow-white md:flex">
      <div className="border-b-3 border-pow-black px-4 py-5">
        <Wordmark />
      </div>

      <nav aria-label="Main" className="flex flex-1 flex-col gap-5 overflow-y-auto py-4">
        {navGroups.map((group) => (
          <div key={group.label}>
            <p className="px-4 pb-1 text-[11px] font-bold tracking-widest text-pow-muted uppercase">
              {group.label}
            </p>
            <ul>
              {group.items.map((item) => (
                <li key={item.href}>
                  <SidebarLink item={item} pathname={pathname} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t-3 border-pow-black py-2">
        <SidebarLink item={settingsItem} pathname={pathname} />
        <form action={signOut}>
          <button
            type="submit"
            className="flex h-11 w-full items-center gap-3 px-4 text-sm font-semibold outline-offset-[-4px] transition-colors hover:bg-pow-off-white"
          >
            <LogOutIcon className="size-5" aria-hidden />
            Sign out
          </button>
        </form>
      </div>
    </aside>
  )
}
