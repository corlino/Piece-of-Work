"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { PlusIcon, SearchIcon, XIcon } from "lucide-react"

import { EmptyState } from "@/components/shell/empty-state"
import { PageHeader } from "@/components/shell/page-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

import { useLibraryEntries, useSkills } from "../api/library"
import {
  ADDITIONAL_CATEGORIES,
  CATEGORY,
  TAB_DEFAULT_CATEGORY,
  TABS,
  isLibraryTab,
  type LibraryTab,
} from "../lib/categories"
import { buildLibraryView } from "../lib/search"
import type { LibraryCategory } from "../lib/types"

import { EntryCard } from "./entry-card"
import { SkillsPanel } from "./skills-panel"

/**
 * Master Library (PRD 4.2–4.3, TAD 7.1): one tab per category, with a
 * search across everything. The tab and search live in the URL.
 */
export function LibraryPage() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const tabParam = searchParams.get("tab")
  const tab: LibraryTab = isLibraryTab(tabParam) ? tabParam : "experience"
  const q = searchParams.get("q") ?? ""

  const entries = useLibraryEntries()
  const skills = useSkills()

  const setParams = useCallback(
    (next: { tab?: LibraryTab; q?: string }) => {
      const params = new URLSearchParams(searchParams)
      if (next.tab !== undefined) {
        if (next.tab === "experience") params.delete("tab")
        else params.set("tab", next.tab)
      }
      if (next.q !== undefined) {
        if (next.q) params.set("q", next.q)
        else params.delete("q")
      }
      const qs = params.toString()
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    },
    [router, pathname, searchParams],
  )

  const view = useMemo(
    () => buildLibraryView(entries.data ?? [], skills.data ?? [], q),
    [entries.data, skills.data, q],
  )
  const counts: Record<LibraryTab, number> = {
    ...Object.fromEntries(Object.entries(view.entries).map(([k, v]) => [k, v.length])),
    skills: view.skills.length,
  } as Record<LibraryTab, number>

  const isPending = entries.isPending || skills.isPending
  const isError = entries.isError || skills.isError
  const libraryEmpty = !isPending && (entries.data?.length ?? 0) === 0 && (skills.data?.length ?? 0) === 0

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Resume Soup"
        title="Master Library"
        description="Your full professional record, stored as reusable pieces. Resumes copy what they use, so editing here never changes a saved resume."
      />

      {isError ? (
        <div role="alert" className="flex flex-col items-start gap-3 border-2 border-pow-black bg-pow-white p-6">
          <p className="font-bold">Couldn&apos;t load your library. Check your connection.</p>
          <Button
            variant="outline"
            onClick={() => {
              entries.refetch()
              skills.refetch()
            }}
          >
            Try again
          </Button>
        </div>
      ) : (
        <>
          <LibrarySearch q={q} onChange={(value) => setParams({ q: value })} />

          <Tabs value={tab} onValueChange={(value) => isLibraryTab(value) && setParams({ tab: value })}>
            <div className="-mx-4 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
              <TabsList aria-label="Library categories" className="h-11">
                {TABS.map((t) => (
                  <TabsTrigger key={t.value} value={t.value} className="h-full gap-2 px-3">
                    {t.label}
                    {!isPending && (
                      <span
                        className="border-2 border-pow-black bg-pow-white px-1 text-[11px]"
                        aria-label={`${counts[t.value]} ${q ? "matching" : ""} items`.replace("  ", " ")}
                      >
                        {counts[t.value]}
                      </span>
                    )}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
            <p className="sr-only" role="status">
              {isPending ? "" : q ? `${counts[tab]} matches in ${TABS.find((t) => t.value === tab)!.label}.` : ""}
            </p>

            {TABS.map((t) => (
              <TabsContent key={t.value} value={t.value} className="mt-4 flex flex-col gap-4 outline-none">
                {isPending ? (
                  <ListSkeleton />
                ) : t.value === "skills" ? (
                  <SkillsPanel
                    skills={view.skills}
                    allSkills={skills.data ?? []}
                    entries={entries.data ?? []}
                    query={q}
                  />
                ) : (
                  <EntryList
                    tab={t.value}
                    entries={view.entries[t.value]}
                    skills={skills.data ?? []}
                    query={q}
                    libraryEmpty={libraryEmpty}
                  />
                )}
              </TabsContent>
            ))}
          </Tabs>
        </>
      )}
    </div>
  )
}

function LibrarySearch({ q, onChange }: { q: string; onChange: (q: string) => void }) {
  const [value, setValue] = useState(q)
  const [urlQ, setUrlQ] = useState(q)

  // Follow the URL on back/forward.
  if (q !== urlQ) {
    setUrlQ(q)
    setValue(q)
  }

  useEffect(() => {
    if (value.trim() === q) return
    const t = setTimeout(() => onChange(value.trim()), 250)
    return () => clearTimeout(t)
  }, [value, q, onChange])

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="library-search">Search the library</Label>
      <div className="flex gap-3">
        <div className="relative flex-1">
          <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            id="library-search"
            type="search"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Titles, companies, achievements, skills…"
            className="pl-9"
          />
        </div>
        {q && (
          <Button
            variant="outline"
            onClick={() => {
              setValue("")
              onChange("")
            }}
          >
            <XIcon aria-hidden /> Clear
          </Button>
        )}
      </div>
    </div>
  )
}

function EntryList({
  tab,
  entries,
  skills,
  query,
  libraryEmpty,
}: {
  tab: Exclude<LibraryTab, "skills">
  entries: ReturnType<typeof buildLibraryView>["entries"]["experience"]
  skills: { id: string; name: string }[]
  query: string
  libraryEmpty: boolean
}) {
  const [additionalCategory, setAdditionalCategory] = useState<LibraryCategory>("summary")
  const category = tab === "additional" ? additionalCategory : TAB_DEFAULT_CATEGORY[tab]
  const config = CATEGORY[category]
  const tabInfo = TABS.find((t) => t.value === tab)!
  const skillNames = new Map(skills.map((s) => [s.id, s.name]))

  const addControls = (
    <div className="flex flex-wrap items-end gap-3">
      {tab === "additional" && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="additional-type">Type</Label>
          <NativeSelect
            id="additional-type"
            className="w-60"
            value={additionalCategory}
            onChange={(e) => setAdditionalCategory(e.target.value as LibraryCategory)}
          >
            {ADDITIONAL_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY[c].label}
              </option>
            ))}
          </NativeSelect>
        </div>
      )}
      <Button asChild>
        <Link href={`/library/new?category=${category}`}>
          <PlusIcon aria-hidden /> Add {config.noun}
        </Link>
      </Button>
    </div>
  )

  if (entries.length === 0) {
    if (query) {
      return (
        <>
          <p className="border-2 border-dashed border-pow-light-grey bg-pow-white p-6 text-center text-sm font-semibold text-pow-muted">
            Nothing in {tabInfo.label} matches &ldquo;{query}&rdquo;.
          </p>
        </>
      )
    }
    return (
      <EmptyState glyph={tabInfo.glyph} title={libraryEmpty ? "Start your library" : `No ${tabInfo.label.toLowerCase()} yet`}>
        <p>{EMPTY_COPY[tab]}</p>
        <div className="mt-5">{addControls}</div>
      </EmptyState>
    )
  }

  return (
    <>
      {addControls}
      <ul className="grid gap-4 lg:grid-cols-2">
        {entries.map((entry) => (
          <li key={entry.id} className="flex">
            <EntryCard entry={entry} skillNames={skillNames} />
          </li>
        ))}
      </ul>
    </>
  )
}

const EMPTY_COPY: Record<Exclude<LibraryTab, "skills">, string> = {
  experience:
    "Add each role once, with its responsibilities and achievements as separate points. You'll pick the ones that fit each application.",
  education: "Add degrees and qualifications, with coursework and academic achievements you might want to mention.",
  certifications: "Add certifications with their issuer, dates and a link to the credential.",
  additional: "Professional summaries, projects, volunteering, publications, awards and languages all live here.",
}

function ListSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-2" aria-busy="true">
      <span className="sr-only">Loading your library</span>
      <Skeleton className="h-40" />
      <Skeleton className="h-40" />
    </div>
  )
}
