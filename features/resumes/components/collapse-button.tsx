"use client"

import { ChevronDownIcon, ChevronRightIcon } from "lucide-react"

import { Button } from "@/components/ui/button"

import { useBuilder } from "./builder-context"

/**
 * Shows or hides one builder card's contents (a disclosure button: its
 * expanded state is announced, the label stays the same).
 */
export function CollapseButton({ id, name, controls }: { id: string; name: string; controls: string }) {
  const { collapsed, toggle } = useBuilder()
  const open = !collapsed.has(id)
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-expanded={open}
      aria-controls={controls}
      aria-label={`${name} contents`}
      title={open ? "Collapse" : "Expand"}
      onClick={() => toggle(id)}
    >
      {open ? <ChevronDownIcon aria-hidden /> : <ChevronRightIcon aria-hidden />}
    </Button>
  )
}

/** "3 entries · 12 points", shown in place of a collapsed card's contents. */
export function CollapsedSummary({ children }: { children: React.ReactNode }) {
  return <p className="text-sm font-semibold text-pow-dark-grey">{children}</p>
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
