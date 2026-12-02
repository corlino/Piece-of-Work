"use client"

import { useId, useState } from "react"
import { PlusIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"

import { useAddCompany, useInboxCompanies, useInboxSettings, useRemoveCompany, useSaveInboxSettings } from "../api/inbox"
import { BOARD_URL, BOARDS, LEVEL_LABEL, LEVELS, SOURCE_LABEL, type InboxBoard, type InboxLevel, type InboxSettings } from "../lib/types"

const checkbox = "mt-0.5 size-5 shrink-0 accent-pow-red"

/** Countries Adzuna searches, by its two-letter code. */
const ADZUNA_COUNTRIES: [string, string][] = [
  ["au", "Australia"],
  ["at", "Austria"],
  ["be", "Belgium"],
  ["br", "Brazil"],
  ["ca", "Canada"],
  ["fr", "France"],
  ["de", "Germany"],
  ["in", "India"],
  ["it", "Italy"],
  ["mx", "Mexico"],
  ["nl", "Netherlands"],
  ["nz", "New Zealand"],
  ["pl", "Poland"],
  ["sg", "Singapore"],
  ["za", "South Africa"],
  ["es", "Spain"],
  ["ch", "Switzerland"],
  ["gb", "United Kingdom"],
  ["us", "United States"],
]

/** The defaults in the migration, for a person who hasn't saved settings yet. */
const DEFAULTS: Omit<InboxSettings, "user_id" | "created_at" | "updated_at"> = {
  enabled: false,
  title_keywords: ["product designer", "ux designer", "ui designer", "ux/ui designer", "ui/ux designer", "interaction designer"],
  exclude_words: ["senior", "sr", "lead", "staff", "principal", "manager", "director", "head"],
  levels: ["intern", "associate", "mid", "unknown"],
  locations: [],
  remote_ok: true,
  max_age_days: 14,
  min_fit: 50,
  use_boards: true,
  use_remotive: true,
  use_adzuna: false,
  adzuna_country: null,
  adzuna_where: null,
  muted_companies: [],
  refreshed_at: null,
  remotive_fetched_at: null,
  last_errors: [],
}

const toLines = (list: string[]) => list.join("\n")
const fromLines = (text: string) => [...new Set(text.split(/[\n,]/).map((s) => s.trim().toLowerCase()).filter(Boolean))].slice(0, 50)
const fromLinesKeepCase = (text: string) => [...new Set(text.split(/\n/).map((s) => s.trim()).filter(Boolean))].slice(0, 100)

/** Settings › Job inbox (PRD 3.8): rules, sources and the company watchlist. */
export function InboxSettingsForm() {
  const settings = useInboxSettings()
  if (settings.isPending) return <Skeleton className="h-64" />
  if (settings.isError) return <p className="font-bold">Couldn&apos;t load the inbox settings.</p>
  return (
    <div className="flex flex-col gap-8">
      <RulesForm key={settings.data?.updated_at ?? "new"} initial={settings.data ?? { ...DEFAULTS, user_id: "", created_at: "", updated_at: "" }} />
      <Watchlist />
    </div>
  )
}

function RulesForm({ initial }: { initial: InboxSettings }) {
  const save = useSaveInboxSettings()
  const id = useId()
  const [enabled, setEnabled] = useState(initial.enabled)
  const [keywords, setKeywords] = useState(toLines(initial.title_keywords))
  const [exclude, setExclude] = useState(toLines(initial.exclude_words))
  const [levels, setLevels] = useState<InboxLevel[]>(initial.levels)
  const [locations, setLocations] = useState(toLines(initial.locations))
  const [remoteOk, setRemoteOk] = useState(initial.remote_ok)
  const [maxAge, setMaxAge] = useState(String(initial.max_age_days))
  const [minFit, setMinFit] = useState(String(initial.min_fit))
  const [useBoards, setUseBoards] = useState(initial.use_boards)
  const [useRemotive, setUseRemotive] = useState(initial.use_remotive)
  const [useAdzuna, setUseAdzuna] = useState(initial.use_adzuna)
  const [country, setCountry] = useState(initial.adzuna_country ?? "")
  const [where, setWhere] = useState(initial.adzuna_where ?? "")
  const [muted, setMuted] = useState(toLines(initial.muted_companies))
  const [error, setError] = useState<string | null>(null)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const age = Number(maxAge)
    const fit = Number(minFit)
    if (!Number.isInteger(age) || age < 1 || age > 60) return setError("Maximum age: enter a whole number of days from 1 to 60.")
    if (!Number.isInteger(fit) || fit < 0 || fit > 100) return setError("Minimum fit: enter a whole number from 0 to 100.")
    if (useAdzuna && !country) return setError("Choose a country for Adzuna, or turn Adzuna off.")
    if (fromLines(keywords).length === 0) return setError("Add at least one job title to look for.")
    setError(null)
    save
      .mutateAsync({
        enabled,
        title_keywords: fromLines(keywords),
        exclude_words: fromLines(exclude),
        levels,
        locations: fromLinesKeepCase(locations),
        remote_ok: remoteOk,
        max_age_days: age,
        min_fit: fit,
        use_boards: useBoards,
        use_remotive: useRemotive,
        use_adzuna: useAdzuna,
        adzuna_country: country || null,
        adzuna_where: where.trim().slice(0, 100) || null,
        muted_companies: fromLinesKeepCase(muted),
      })
      .then(
        () => toast.success(enabled ? "Inbox settings saved. New postings arrive with the next refresh." : "Inbox settings saved."),
        () => toast.error("Couldn't save the inbox settings. Try again."),
      )
  }

  const hint = (text: string, hintId: string) => (
    <p id={hintId} className="text-xs font-semibold text-pow-muted">
      {text}
    </p>
  )

  return (
    <form className="flex flex-col gap-5" onSubmit={submit} noValidate>
      <label className="flex items-start gap-3 text-sm font-bold">
        <input type="checkbox" className={checkbox} checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
        Turn on the job inbox
      </label>

      <div className="grid gap-5 md:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-keywords`}>Job titles to look for</Label>
          <Textarea id={`${id}-keywords`} rows={6} value={keywords} onChange={(e) => setKeywords(e.target.value)} aria-describedby={`${id}-keywords-hint`} />
          {hint("One per line. A posting's title must contain one of them.", `${id}-keywords-hint`)}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-exclude`}>Words that rule a title out</Label>
          <Textarea id={`${id}-exclude`} rows={6} value={exclude} onChange={(e) => setExclude(e.target.value)} aria-describedby={`${id}-exclude-hint`} />
          {hint("One per line, matched as whole words, such as senior or lead.", `${id}-exclude-hint`)}
        </div>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-bold">Levels to show</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {LEVELS.map((level) => (
            <label key={level} className="flex items-start gap-2 text-sm font-medium">
              <input
                type="checkbox"
                className={checkbox}
                checked={levels.includes(level)}
                onChange={(e) => setLevels((all) => (e.target.checked ? [...all, level] : all.filter((l) => l !== level)))}
              />
              {LEVEL_LABEL[level]}
            </label>
          ))}
        </div>
        {hint("The AI reads the level from the posting's requirements, not only its title.", `${id}-levels-hint`)}
      </fieldset>

      <div className="grid gap-5 md:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-locations`}>Locations</Label>
          <Textarea id={`${id}-locations`} rows={3} value={locations} onChange={(e) => setLocations(e.target.value)} aria-describedby={`${id}-locations-hint`} />
          {hint("One per line, such as London, UK or United States (US, USA and NYC work too). Many postings name only a city, so list cities as well. Leave empty for anywhere.", `${id}-locations-hint`)}
          <label className="mt-1 flex items-start gap-3 text-sm font-medium">
            <input type="checkbox" className={checkbox} checked={remoteOk} onChange={(e) => setRemoteOk(e.target.checked)} />
            Include remote jobs open to these locations or worldwide
          </label>
        </div>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-age`}>Maximum age (days)</Label>
            <Input id={`${id}-age`} inputMode="numeric" className="w-28" value={maxAge} onChange={(e) => setMaxAge(e.target.value)} aria-describedby={`${id}-age-hint`} />
            {hint("Counted from the day the job was first posted.", `${id}-age-hint`)}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-fit`}>Minimum fit score</Label>
            <Input id={`${id}-fit`} inputMode="numeric" className="w-28" value={minFit} onChange={(e) => setMinFit(e.target.value)} aria-describedby={`${id}-fit-hint`} />
            {hint("Lower scores are kept behind “Show lower matches”.", `${id}-fit-hint`)}
          </div>
        </div>
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-bold">Sources</legend>
        <label className="flex items-start gap-3 text-sm font-medium">
          <input type="checkbox" className={checkbox} checked={useBoards} onChange={(e) => setUseBoards(e.target.checked)} />
          Company job boards on your watchlist (below)
        </label>
        <label className="flex items-start gap-3 text-sm font-medium">
          <input type="checkbox" className={checkbox} checked={useRemotive} onChange={(e) => setUseRemotive(e.target.checked)} />
          Remotive (remote design jobs, listed a day late)
        </label>
        <label className="flex items-start gap-3 text-sm font-medium">
          <input type="checkbox" className={checkbox} checked={useAdzuna} onChange={(e) => setUseAdzuna(e.target.checked)} />
          Adzuna (searches many job boards by title)
        </label>
        {useAdzuna && (
          <div className="grid gap-4 pl-8 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-country`}>Adzuna country</Label>
              <NativeSelect id={`${id}-country`} value={country} onChange={(e) => setCountry(e.target.value)}>
                <option value="">Choose…</option>
                {ADZUNA_COUNTRIES.map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-where`}>Area (optional)</Label>
              <Input id={`${id}-where`} value={where} onChange={(e) => setWhere(e.target.value)} placeholder="e.g. Manchester" />
            </div>
          </div>
        )}
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-muted`}>Muted companies</Label>
        <Textarea id={`${id}-muted`} rows={3} value={muted} onChange={(e) => setMuted(e.target.value)} aria-describedby={`${id}-muted-hint`} />
        {hint("One per line. Their postings are skipped.", `${id}-muted-hint`)}
      </div>

      {error && (
        <p role="alert" className="flex items-start gap-2 text-sm font-bold">
          <span aria-hidden className="mt-1 inline-block size-2.5 shrink-0 bg-pow-red" />
          {error}
        </p>
      )}
      <Button type="submit" className="self-start" disabled={save.isPending}>
        Save inbox settings
      </Button>
    </form>
  )
}

const SLUG = /^[A-Za-z0-9._-]{1,100}$/

function Watchlist() {
  const companies = useInboxCompanies()
  const add = useAddCompany()
  const remove = useRemoveCompany()
  const id = useId()
  const [board, setBoard] = useState<InboxBoard>("greenhouse")
  const [slug, setSlug] = useState("")
  const [name, setName] = useState("")
  const [error, setError] = useState<string | null>(null)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const s = slug.trim().replace(/^https?:\/\/[^/]+\//i, "").split(/[/?#]/)[0]
    if (!SLUG.test(s)) return setError("Enter the company's name as it appears in the board's address, such as figma.")
    const n = name.trim() || s
    setError(null)
    add.mutateAsync({ board, slug: s, name: n.slice(0, 100) }).then(
      () => {
        setSlug("")
        setName("")
        toast.success(`${n} added to the watchlist.`)
      },
      (err: Error) => setError(/duplicate|unique/i.test(err.message) ? "That company is already on the watchlist." : "Couldn't add the company. Try again."),
    )
  }

  return (
    <section aria-labelledby={`${id}-heading`} className="flex flex-col gap-3">
      <h3 id={`${id}-heading`} className="text-base font-extrabold">
        Company watchlist
      </h3>
      <p className="text-sm font-medium text-pow-dark-grey">
        Companies whose own job boards are checked each day. Find the board from the company&apos;s careers page: the
        name is the part after {BOARD_URL.greenhouse}, {BOARD_URL.lever} or {BOARD_URL.ashby}
      </p>
      {companies.isPending ? (
        <Skeleton className="h-16" />
      ) : companies.data && companies.data.length > 0 ? (
        <ul className="flex flex-col divide-y-2 divide-pow-light-grey border-2 border-pow-black">
          {companies.data.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span>
                <span className="font-bold">{c.name}</span>{" "}
                <span className="font-medium text-pow-dark-grey">
                  {SOURCE_LABEL[c.board]} · {c.slug}
                </span>
              </span>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove ${c.name}`}
                disabled={remove.isPending}
                onClick={() => remove.mutateAsync(c.id).catch(() => toast.error("Couldn't remove it. Try again."))}
              >
                <Trash2Icon aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm font-semibold">No companies yet.</p>
      )}
      <form className="grid items-end gap-3 sm:grid-cols-[10rem_1fr_1fr_auto]" onSubmit={submit} noValidate>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-board`}>Board</Label>
          <NativeSelect id={`${id}-board`} value={board} onChange={(e) => setBoard(e.target.value as InboxBoard)}>
            {BOARDS.map((b) => (
              <option key={b} value={b}>
                {SOURCE_LABEL[b]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-slug`}>Name in the address</Label>
          <Input
            id={`${id}-slug`}
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="figma"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-name`}>Company name</Label>
          <Input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} placeholder="Figma" />
        </div>
        <Button type="submit" variant="outline" disabled={add.isPending}>
          <PlusIcon aria-hidden /> Add
        </Button>
      </form>
      {error && (
        <p id={`${id}-error`} role="alert" className="flex items-start gap-2 text-sm font-bold">
          <span aria-hidden className="mt-1 inline-block size-2.5 shrink-0 bg-pow-red" />
          {error}
        </p>
      )}
    </section>
  )
}
