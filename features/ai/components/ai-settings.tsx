"use client"

import { useId, useState } from "react"
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"

import {
  useAIStatus,
  useAIUsage,
  useDeleteSynonyms,
  useSaveSynonyms,
  useSetDailyLimit,
  useSynonyms,
  type SynonymGroup,
} from "../api/ai"
import { DEFAULT_SYNONYMS } from "../lib/match"
import { QuotaBanner, UsageMeter } from "./usage-meter"

function FieldError({ id, message }: { id: string; message: string | null }) {
  if (!message) return null
  return (
    <p id={id} className="flex items-start gap-2 text-sm font-bold">
      <span aria-hidden className="mt-1 inline-block size-2.5 shrink-0 bg-pow-red" />
      {message}
    </p>
  )
}

/** Settings › AI usage (TAD 6.7): today's meter, providers and the daily limit. */
export function AIUsageSettings() {
  const usage = useAIUsage()
  const status = useAIStatus()
  const setLimit = useSetDailyLimit()
  const id = useId()
  const [value, setValue] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (usage.isPending) return <Skeleton className="h-24" />
  if (usage.isError) return <p className="font-bold">Couldn&apos;t load AI usage.</p>
  const limit = usage.data.gemini.limit
  const shown = value ?? String(limit)

  return (
    <div className="flex flex-col gap-4">
      <QuotaBanner quota={usage.data} configured={status.data ? status.data.providers.length > 0 : undefined} />
      <UsageMeter quota={usage.data} />
      {status.data && (
        <ul className="flex flex-col gap-1 text-sm font-semibold">
          <li>
            Gemini: {status.data.providers.includes("gemini") ? `set up (${status.data.models.gemini})` : "no API key"}
          </li>
          <li>
            Groq (backup): {status.data.providers.includes("groq") ? `set up (${status.data.models.groq})` : "no API key"}
          </li>
        </ul>
      )}
      <div className="flex flex-col gap-1 border-l-4 border-pow-black pl-3 text-xs font-medium text-pow-dark-grey">
        <p>What&apos;s sent: the job description, your library and resume text. Never your contact details.</p>
        <p>
          On Gemini&apos;s free tier, Google may use what you send to improve its products, and people may review
          it.{" "}
          <a
            className="font-bold text-pow-black underline"
            href="https://ai.google.dev/gemini-api/terms"
            target="_blank"
            rel="noreferrer"
          >
            Gemini API terms
          </a>{" "}
          ·{" "}
          <a className="font-bold text-pow-black underline" href="https://groq.com/privacy-policy" target="_blank" rel="noreferrer">
            Groq privacy policy
          </a>
        </p>
      </div>
      <form
        className="flex flex-col gap-1.5"
        onSubmit={(e) => {
          e.preventDefault()
          const n = Number(shown)
          if (!Number.isInteger(n) || n < 1 || n > 10_000) {
            setError("Enter a whole number from 1 to 10,000.")
            return
          }
          setError(null)
          setLimit.mutateAsync(n).then(
            () => {
              setValue(null)
              toast.success("Daily limit saved.")
            },
            () => toast.error("Couldn't save the limit. Try again."),
          )
        }}
      >
        <Label htmlFor={id}>Gemini requests per day</Label>
        <div className="flex gap-2">
          <Input
            id={id}
            inputMode="numeric"
            className="w-28"
            value={shown}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : `${id}-hint`}
            onChange={(e) => setValue(e.target.value)}
          />
          <Button type="submit" variant="outline" disabled={setLimit.isPending || shown === String(limit)}>
            Save
          </Button>
        </div>
        {error ? (
          <FieldError id={`${id}-error`} message={error} />
        ) : (
          <p id={`${id}-hint`} className="text-xs font-semibold text-pow-muted">
            Match what Google AI Studio shows for your project. Groq takes over after this many. A real daily-limit
            error from Gemini switches early either way.
          </p>
        )}
      </form>
    </div>
  )
}

const splitTerms = (value: string) => [...new Set(value.split(",").map((t) => t.trim()).filter(Boolean))]

function SynonymRow({ group }: { group: SynonymGroup }) {
  const save = useSaveSynonyms()
  const remove = useDeleteSynonyms()
  const id = useId()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(group.terms.join(", "))
  const [error, setError] = useState<string | null>(null)
  const name = group.terms.join(" = ")

  if (editing)
    return (
      <li className="border-2 border-pow-black p-3">
        <form
          className="flex flex-col gap-1.5"
          onSubmit={(e) => {
            e.preventDefault()
            const terms = splitTerms(value)
            if (terms.length < 2) {
              setError("Enter at least two terms, separated by commas.")
              return
            }
            save.mutateAsync({ id: group.id, terms }).then(
              () => setEditing(false),
              () => toast.error("Couldn't save. Try again."),
            )
          }}
        >
          <Label htmlFor={id}>Terms that mean the same</Label>
          <Input
            id={id}
            value={value}
            autoFocus
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={(e) => setValue(e.target.value)}
          />
          <FieldError id={`${id}-error`} message={error} />
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={save.isPending}>
              Save
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      </li>
    )

  return (
    <li className="flex items-center justify-between gap-3 border-b-2 border-pow-light-grey py-2 last:border-b-0">
      <span className="text-sm font-semibold break-words">{name}</span>
      <span className="flex shrink-0 gap-1">
        <Button size="icon-sm" variant="ghost" aria-label={`Edit ${name}`} onClick={() => setEditing(true)}>
          <PencilIcon aria-hidden />
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={`Delete ${name}`}
          onClick={() =>
            remove.mutateAsync(group.id).then(
              () => toast.success(`Deleted ${name}.`),
              () => toast.error("Couldn't delete. Try again."),
            )
          }
        >
          <Trash2Icon aria-hidden />
        </Button>
      </span>
    </li>
  )
}

/** Settings › Keyword synonyms (TAD 6.1): terms that count as one keyword. */
export function SynonymSettings() {
  const synonyms = useSynonyms()
  const save = useSaveSynonyms()
  const id = useId()
  const [value, setValue] = useState("")
  const [error, setError] = useState<string | null>(null)

  if (synonyms.isPending) return <Skeleton className="h-24" />
  if (synonyms.isError) return <p className="font-bold">Couldn&apos;t load synonyms.</p>

  return (
    <div className="flex flex-col gap-4">
      {synonyms.data.length === 0 ? (
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm font-semibold text-pow-dark-grey">
            No synonyms yet. Common pairs such as UX = user experience are added with your first analysis.
          </p>
          <Button
            size="sm"
            variant="outline"
            disabled={save.isPending}
            onClick={async () => {
              for (const terms of DEFAULT_SYNONYMS) await save.mutateAsync({ terms }).catch(() => undefined)
              toast.success("Added the common pairs.")
            }}
          >
            Add common pairs now
          </Button>
        </div>
      ) : (
        <ul className="flex flex-col">
          {synonyms.data.map((g) => (
            <SynonymRow key={g.id} group={g} />
          ))}
        </ul>
      )}
      <form
        className="flex flex-col gap-1.5"
        onSubmit={(e) => {
          e.preventDefault()
          const terms = splitTerms(value)
          if (terms.length < 2) {
            setError("Enter at least two terms, separated by commas.")
            return
          }
          setError(null)
          save.mutateAsync({ terms }).then(
            () => {
              setValue("")
              toast.success(`Added ${terms.join(" = ")}.`)
            },
            () => toast.error("Couldn't add the synonyms. Try again."),
          )
        }}
      >
        <Label htmlFor={id}>Add synonyms</Label>
        <div className="flex gap-2">
          <Input
            id={id}
            value={value}
            placeholder="e.g. CRM, customer relationship management"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : `${id}-hint`}
            onChange={(e) => setValue(e.target.value)}
          />
          <Button type="submit" variant="outline" disabled={save.isPending}>
            <PlusIcon aria-hidden /> Add
          </Button>
        </div>
        {error ? (
          <FieldError id={`${id}-error`} message={error} />
        ) : (
          <p id={`${id}-hint`} className="text-xs font-semibold text-pow-muted">
            Separate the terms with commas. Matching ignores case and simple plurals.
          </p>
        )}
      </form>
    </div>
  )
}
