"use client"

import { useState } from "react"
import Link from "next/link"
import { LibraryIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { CATEGORY, ITEM_KIND_LABEL } from "@/features/library/lib/categories"
import { formatRange } from "@/features/library/lib/dates"
import { readDetails } from "@/features/library/lib/schema"
import { compareEntries, normalize } from "@/features/library/lib/search"
import type { LibraryEntry } from "@/features/library/lib/types"

import {
  categoriesForSection,
  findEntryBySource,
  hasItem,
  hasSkill,
  hasSummary,
  libraryItemsInOrder,
  mapEntry,
  mapSection,
  toggleItem,
  toggleLibraryEntry,
  toggleSkill,
  toggleSummary,
} from "../lib/build"
import type { ResumeSection } from "../lib/snapshot"

import { useBuilder } from "./builder-context"

const checkbox = "mt-0.5 size-5 shrink-0 accent-pow-red"

/**
 * The library drawer (TAD 7.4): checkboxes per entry and per item. Ticking
 * copies library text into this resume; unticking removes it from this
 * resume only. Full screen on phones.
 */
export function LibraryPicker({ section }: { section: ResumeSection }) {
  const { library } = useBuilder()
  const [query, setQuery] = useState("")
  const title = section.title || "this section"

  const categories = categoriesForSection(section.type)
  const entries = library.entries.filter((e) => categories.includes(e.category)).sort(compareEntries)
  const q = normalize(query)
  const matches = (text: string) => !q || normalize(text).includes(q)

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm">
          <LibraryIcon aria-hidden /> Choose from library
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
        <SheetHeader className="border-b-2 border-pow-black pr-14">
          <SheetTitle className="font-display text-2xl font-normal uppercase">Add to {title}</SheetTitle>
          <SheetDescription className="font-medium text-pow-dark-grey">
            Tick what this resume should include. Unticking removes it from this resume only; your library keeps it.
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-4 pb-8">
          <div className="flex flex-col gap-2">
            <Label htmlFor={`picker-search-${section.id}`}>Filter</Label>
            <Input
              id={`picker-search-${section.id}`}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={section.type === "skills" ? "e.g. research" : "Title, company or text"}
            />
          </div>

          {section.type === "skills" ? (
            <SkillChoices section={section} matches={matches} />
          ) : section.type === "summary" ? (
            <SummaryChoices section={section} entries={entries.filter((e) => matches(e.title + " " + (readDetails(e.details).description ?? "")))} />
          ) : (
            <EntryChoices
              section={section}
              entries={entries.filter(
                (e) => matches([e.title, e.organization ?? ""].join(" ")) || e.library_items.some((i) => matches(i.text)),
              )}
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="border-2 border-dashed border-pow-light-grey p-5 text-sm font-semibold text-pow-muted">{children}</div>
  )
}

function SkillChoices({ section, matches }: { section: ResumeSection; matches: (t: string) => boolean }) {
  const { library, update, announce } = useBuilder()
  const skills = library.skills.filter((s) => matches(s.name))
  if (library.skills.length === 0)
    return (
      <Empty>
        No skills in your library yet. <Link className="underline" href="/library?tab=skills">Add skills</Link>
      </Empty>
    )
  if (skills.length === 0) return <Empty>No skills match.</Empty>
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-2 text-sm font-extrabold">Skills</legend>
      {skills.map((skill) => {
        const checked = hasSkill(section, skill.id)
        return (
          <label key={skill.id} className="flex items-start gap-3 border-2 border-transparent p-2 text-sm font-semibold hover:border-pow-black">
            <input
              type="checkbox"
              className={checkbox}
              checked={checked}
              onChange={() => {
                update((d) => mapSection(d, section.id, (s) => toggleSkill(s, skill)))
                announce(checked ? `Removed ${skill.name}.` : `Added ${skill.name}.`)
              }}
            />
            {skill.name}
          </label>
        )
      })}
    </fieldset>
  )
}

function SummaryChoices({ section, entries }: { section: ResumeSection; entries: LibraryEntry[] }) {
  const { update, announce } = useBuilder()
  if (entries.length === 0)
    return (
      <Empty>
        No saved summaries match. Add one under Additional in the{" "}
        <Link className="underline" href="/library?tab=additional">
          library
        </Link>
        , or write one for this resume.
      </Empty>
    )
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-extrabold">Summaries</legend>
      {entries.map((entry) => {
        const checked = hasSummary(section, entry.id)
        return (
          <label key={entry.id} className="flex items-start gap-3 border-2 border-pow-black bg-pow-white p-3">
            <input
              type="checkbox"
              className={checkbox}
              checked={checked}
              onChange={() => {
                update((d) => mapSection(d, section.id, (s) => toggleSummary(s, entry)))
                announce(checked ? `Removed ${entry.title}.` : `Added ${entry.title}.`)
              }}
            />
            <span className="flex flex-col gap-1">
              <span className="text-sm font-extrabold">{entry.title}</span>
              <span className="line-clamp-3 text-sm font-medium text-pow-dark-grey">
                {readDetails(entry.details).description}
              </span>
            </span>
          </label>
        )
      })}
    </fieldset>
  )
}

function EntryChoices({ section, entries }: { section: ResumeSection; entries: LibraryEntry[] }) {
  const { update, announce } = useBuilder()
  const categories = categoriesForSection(section.type)
  if (entries.length === 0) {
    const noun = categories.length ? CATEGORY[categories[0]].noun : "entries"
    return (
      <Empty>
        Nothing in your library for this section yet.{" "}
        {categories[0] && (
          <Link className="underline" href={`/library/new?category=${categories[0]}`}>
            Add {noun}
          </Link>
        )}
      </Empty>
    )
  }

  return (
    <ul className="flex flex-col gap-3">
      {entries.map((entry) => {
        const inResume = findEntryBySource(section, entry.id)
        const items = libraryItemsInOrder(entry)
        const dates = formatRange(entry)
        const name = [entry.title, entry.organization].filter(Boolean).join(" · ")
        return (
          <li key={entry.id} className="border-2 border-pow-black bg-pow-white">
            <label className="flex items-start gap-3 p-3">
              <input
                type="checkbox"
                className={checkbox}
                checked={Boolean(inResume)}
                onChange={() => {
                  update((d) => mapSection(d, section.id, (s) => toggleLibraryEntry(s, entry, new Date().toISOString())))
                  announce(inResume ? `Removed ${name} from this resume.` : `Added ${name} with all its points.`)
                }}
              />
              <span className="flex flex-col">
                <span className="text-sm font-extrabold">{name}</span>
                {dates && <span className="text-xs font-semibold text-pow-dark-grey">{dates}</span>}
              </span>
            </label>
            {inResume && items.length > 0 && (
              <fieldset className="flex flex-col gap-1 border-t-2 border-pow-black bg-pow-off-white p-3 pl-11">
                <legend className="sr-only">Points from {name}</legend>
                {items.map((item) => {
                  const checked = hasItem(inResume, item.id)
                  return (
                    <label key={item.id} className="flex items-start gap-3 text-sm font-medium">
                      <input
                        type="checkbox"
                        className={checkbox}
                        checked={checked}
                        onChange={() => {
                          update((d) => mapEntry(d, section.id, inResume.id, (e) => toggleItem(e, entry, item)))
                          announce(checked ? "Point removed from this resume." : "Point added.")
                        }}
                      />
                      <span>
                        <span className="sr-only">{ITEM_KIND_LABEL[item.kind].one}: </span>
                        {item.text}
                      </span>
                    </label>
                  )
                })}
              </fieldset>
            )}
          </li>
        )
      })}
    </ul>
  )
}
