"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowDownIcon, ArrowUpIcon, ChevronDownIcon, ChevronUpIcon, PlusIcon, RefreshCwIcon, XIcon } from "lucide-react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

import { customEntry, isStale, mapEntry, mapSection, moveById, pullLatest, removeById } from "../lib/build"
import { MAX_LINE, MAX_TEXT, SECTION_LABEL, isListSection, type ResumeEntry, type ResumeSection } from "../lib/snapshot"

import { BlockList } from "./block-list"
import { focusAfterMove, useBuilder } from "./builder-context"
import { CollapseButton, CollapsedSummary, plural } from "./collapse-button"
import { LibraryPicker } from "./library-picker"

const NOUN: Record<string, string> = { summary: "paragraph", skills: "skill", custom: "line" }

/** One resume section: its heading, order controls and content. */
export function SectionEditor({ section, index, total }: { section: ResumeSection; index: number; total: number }) {
  const { update, announce, collapsed } = useBuilder()
  const open = !collapsed.has(section.id)
  const prefix = `section-${section.id}`
  const headingId = `${prefix}-heading`
  const name = section.title || SECTION_LABEL[section.type]
  const list = isListSection(section.type)
  const count = list ? section.blocks.length : section.entries.length

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4 border-2 border-pow-black bg-pow-white p-3 shadow-brutal-sm sm:p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2">
          <CollapseButton id={section.id} name={name} controls={`${prefix}-body`} />
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-xs font-bold tracking-widest uppercase text-pow-dark-grey">{SECTION_LABEL[section.type]}</p>
            <h2 id={headingId} className="text-xl font-extrabold break-words">
              {name}
            </h2>
          </div>
        </div>
        <div className="flex shrink-0 gap-1">
          <Button
            id={`${prefix}-up`}
            variant="ghost"
            size="icon-sm"
            disabled={index === 0}
            aria-label={`Move ${name} section up`}
            onClick={() => {
              update((d) => ({ ...d, sections: moveById(d.sections, section.id, -1) }))
              announce(`${name} moved to position ${index} of ${total}.`)
              focusAfterMove(prefix, -1)
            }}
          >
            <ArrowUpIcon aria-hidden />
          </Button>
          <Button
            id={`${prefix}-down`}
            variant="ghost"
            size="icon-sm"
            disabled={index === total - 1}
            aria-label={`Move ${name} section down`}
            onClick={() => {
              update((d) => ({ ...d, sections: moveById(d.sections, section.id, 1) }))
              announce(`${name} moved to position ${index + 2} of ${total}.`)
              focusAfterMove(prefix, 1)
            }}
          >
            <ArrowDownIcon aria-hidden />
          </Button>
          <RemoveSection section={section} name={name} empty={count === 0} />
        </div>
      </div>

      {!open && <CollapsedSummary>{sectionSummary(section)}</CollapsedSummary>}
      <div id={`${prefix}-body`} hidden={!open} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${prefix}-title`}>Section heading</Label>
        <Input
          id={`${prefix}-title`}
          value={section.title}
          maxLength={80}
          onChange={(e) => update((d) => mapSection(d, section.id, (s) => ({ ...s, title: e.target.value })))}
        />
      </div>

      {section.type !== "custom" && (
        <div className="flex flex-wrap gap-2">
          <LibraryPicker section={section} />
          {!list && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                const entry = customEntry()
                update((d) => mapSection(d, section.id, (s) => ({ ...s, entries: [...s.entries, entry] })))
                announce("Added a blank entry for this resume.")
                requestAnimationFrame(() => document.getElementById(`entry-${entry.id}-title`)?.focus())
              }}
            >
              <PlusIcon aria-hidden /> Write a new entry
            </Button>
          )}
        </div>
      )}

      {list ? (
        <BlockList
          blocks={section.blocks}
          noun={NOUN[section.type] ?? "line"}
          links={section.type === "custom"}
          addLabel={section.type === "skills" ? "Add a skill for this resume" : section.type === "summary" ? "Write a summary for this resume" : "Add a line"}
          onChange={(fn) => update((d) => mapSection(d, section.id, (s) => ({ ...s, blocks: fn(s.blocks) })))}
        />
      ) : section.entries.length === 0 ? (
        <p className="text-sm font-medium text-pow-muted">Nothing here yet. Choose from your library, or write a new entry.</p>
      ) : (
        <ol className="flex flex-col gap-4">
          {section.entries.map((entry, i) => (
            <EntryEditor key={entry.id} section={section} entry={entry} index={i} total={section.entries.length} />
          ))}
        </ol>
      )}
      </div>
    </section>
  )
}

function sectionSummary(section: ResumeSection): string {
  if (isListSection(section.type)) {
    return section.blocks.length ? plural(section.blocks.length, NOUN[section.type] ?? "line") : "Empty"
  }
  if (section.entries.length === 0) return "Empty"
  const points = section.entries.reduce((n, e) => n + e.blocks.length, 0)
  return [plural(section.entries.length, "entry", "entries"), points ? plural(points, "point") : null].filter(Boolean).join(" · ")
}

function RemoveSection({ section, name, empty }: { section: ResumeSection; name: string; empty: boolean }) {
  const { update, announce } = useBuilder()
  const remove = () => {
    update((d) => ({ ...d, sections: removeById(d.sections, section.id) }))
    announce(`Removed the ${name} section from this resume.`)
    requestAnimationFrame(() => document.getElementById("add-section")?.focus())
  }
  const trigger = (
    <Button variant="ghost" size="icon-sm" aria-label={`Remove ${name} section from this resume`} title="Remove from this resume" onClick={empty ? remove : undefined}>
      <XIcon aria-hidden />
    </Button>
  )
  if (empty) return trigger
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove {name} from this resume?</AlertDialogTitle>
          <AlertDialogDescription className="font-medium text-pow-dark-grey">
            Its content leaves this resume, including wording you changed here. Your library in Panopticon isn&apos;t affected,
            and saved versions keep their copy.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={remove}>
            Remove section
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

const ENTRY_FIELDS: { key: keyof ResumeEntry; label: string; wide?: boolean; long?: boolean }[] = [
  { key: "title", label: "Title", wide: true },
  { key: "organization", label: "Organization" },
  { key: "location", label: "Location" },
  { key: "dates", label: "Dates", },
  { key: "detail", label: "Detail (field of study, level)" },
  { key: "description", label: "Description", wide: true, long: true },
  { key: "tools", label: "Tools", wide: true },
  { key: "link", label: "Link", wide: true },
]

function EntryEditor({ section, entry, index, total }: { section: ResumeSection; entry: ResumeEntry; index: number; total: number }) {
  const { update, announce, library, collapsed } = useBuilder()
  const [open, setOpen] = useState(entry.source === null && !entry.title)
  const expanded = !collapsed.has(entry.id)
  const prefix = `entry-${entry.id}`
  const libraryEntry = entry.source ? library.entriesById.get(entry.source.entryId) : undefined
  const stale = libraryEntry ? isStale(entry, libraryEntry) : false
  const name = [entry.title, entry.organization].filter(Boolean).join(" · ") || "Untitled entry"
  const change = (fn: (e: ResumeEntry) => ResumeEntry) => update((d) => mapEntry(d, section.id, entry.id, fn))

  return (
    <li className="flex flex-col gap-3 border-2 border-pow-black bg-pow-off-white p-2 sm:p-3 md:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          <CollapseButton id={entry.id} name={name} controls={`${prefix}-body`} />
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="font-extrabold break-words">{name}</h3>
          {entry.dates && <p className="text-xs font-semibold text-pow-dark-grey">{entry.dates}</p>}
          <div className="flex flex-wrap gap-1.5">
            {entry.source === null && <Badge variant="outline">Custom entry</Badge>}
            {entry.source && entry.edited && <Badge variant="outline">Edited for this resume</Badge>}
            {entry.source && !libraryEntry && <Badge variant="outline">No longer in your library</Badge>}
            {stale && <Badge variant="default">Library updated</Badge>}
          </div>
          {!expanded && <CollapsedSummary>{entry.blocks.length ? plural(entry.blocks.length, "point") : "No points"}</CollapsedSummary>}
        </div>
        </div>
        <div className="flex shrink-0 gap-1">
          <Button
            id={`${prefix}-up`}
            variant="ghost"
            size="icon-sm"
            disabled={index === 0}
            aria-label={`Move ${name} up`}
            onClick={() => {
              update((d) => mapSection(d, section.id, (s) => ({ ...s, entries: moveById(s.entries, entry.id, -1) })))
              announce(`Moved to position ${index} of ${total}.`)
              focusAfterMove(prefix, -1)
            }}
          >
            <ArrowUpIcon aria-hidden />
          </Button>
          <Button
            id={`${prefix}-down`}
            variant="ghost"
            size="icon-sm"
            disabled={index === total - 1}
            aria-label={`Move ${name} down`}
            onClick={() => {
              update((d) => mapSection(d, section.id, (s) => ({ ...s, entries: moveById(s.entries, entry.id, 1) })))
              announce(`Moved to position ${index + 2} of ${total}.`)
              focusAfterMove(prefix, 1)
            }}
          >
            <ArrowDownIcon aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove ${name} from this resume`}
            title="Remove from this resume"
            onClick={() => {
              update((d) => mapSection(d, section.id, (s) => ({ ...s, entries: removeById(s.entries, entry.id) })))
              announce(`Removed ${name} from this resume. It's still in your library.`)
              requestAnimationFrame(() => document.getElementById(`section-${section.id}-title`)?.focus())
            }}
          >
            <XIcon aria-hidden />
          </Button>
        </div>
      </div>

      <div id={`${prefix}-body`} hidden={!expanded} className="flex flex-col gap-3">
      {stale && libraryEntry && (
        <div className="flex flex-col gap-2 border-2 border-pow-black bg-pow-white p-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-semibold">
            This entry changed in your library after you added it. Wording you changed for this resume is kept.
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              change((e) => pullLatest(e, libraryEntry, new Date().toISOString()))
              announce("Updated from your library.")
            }}
          >
            <RefreshCwIcon aria-hidden /> Pull latest
          </Button>
        </div>
      )}

      <Button
        variant="ghost"
        size="sm"
        className="self-start"
        aria-expanded={open}
        aria-controls={`${prefix}-fields`}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? <ChevronUpIcon aria-hidden /> : <ChevronDownIcon aria-hidden />} {open ? "Hide details" : "Edit details"}
      </Button>
      {open && (
        <div id={`${prefix}-fields`} className="grid gap-3 sm:grid-cols-2">
          {ENTRY_FIELDS.map((f) => {
            const id = `${prefix}-${f.key}`
            const value = entry[f.key] as string
            const onChange = (v: string) => change((e) => ({ ...e, [f.key]: v, edited: true }))
            return (
              <div key={f.key} className={`flex flex-col gap-1.5 ${f.wide ? "sm:col-span-2" : ""}`}>
                <Label htmlFor={id}>{f.label}</Label>
                {f.long ? (
                  <Textarea id={id} rows={3} maxLength={MAX_TEXT} value={value} onChange={(e) => onChange(e.target.value)} />
                ) : (
                  <Input id={id} maxLength={MAX_LINE} value={value} onChange={(e) => onChange(e.target.value)} />
                )}
              </div>
            )
          })}
          <p className="text-xs font-semibold text-pow-muted sm:col-span-2">
            Changes apply to this resume only.{" "}
            {libraryEntry && (
              <Link className="underline" href={`/library/${libraryEntry.id}`}>
                Edit the library entry
              </Link>
            )}
          </p>
        </div>
      )}

      <BlockList
        blocks={entry.blocks}
        noun="point"
        links
        addLabel="Add a point for this resume"
        onChange={(fn) => change((e) => ({ ...e, blocks: fn(e.blocks) }))}
      />
      </div>
    </li>
  )
}
