"use client"

import Link from "next/link"
import { PlusIcon, UserRoundIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

import { useProfile } from "../api/resumes"
import { headerFromProfile } from "../lib/build"
import { MAX_LINE, type ResumeHeader } from "../lib/snapshot"

import { useBuilder } from "./builder-context"
import { CollapseButton, CollapsedSummary } from "./collapse-button"

const FIELDS: { key: Exclude<keyof ResumeHeader, "links">; label: string; type?: string; autoComplete?: string }[] = [
  { key: "name", label: "Name", autoComplete: "name" },
  { key: "headline", label: "Headline", autoComplete: "organization-title" },
  { key: "email", label: "Email", type: "email", autoComplete: "email" },
  { key: "phone", label: "Phone", type: "tel", autoComplete: "tel" },
  { key: "location", label: "Location", autoComplete: "address-level2" },
]

/** The contact header. It starts as a copy of the profile in Settings. */
export function HeaderEditor() {
  const { draft, update, announce, collapsed } = useBuilder()
  const open = !collapsed.has("header")
  const profile = useProfile()
  const header = draft.header
  const set = (patch: Partial<ResumeHeader>) => update((d) => ({ ...d, header: { ...d.header, ...patch } }))

  return (
    <section aria-labelledby="header-heading" className="flex flex-col gap-4 border-2 border-pow-black bg-pow-white p-3 shadow-brutal-sm sm:p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2">
          <CollapseButton id="header" name="Contact details" controls="header-body" />
          <div className="flex flex-col gap-1">
            <p className="text-xs font-bold tracking-widest uppercase text-pow-dark-grey">Header</p>
            <h2 id="header-heading" className="text-xl font-extrabold">
              Contact details
            </h2>
          </div>
        </div>
        <Button
          hidden={!open}
          variant="outline"
          size="sm"
          disabled={!profile.data}
          onClick={() => {
            set({ ...headerFromProfile(profile.data, header.headline) })
            announce("Contact details copied from your profile.")
          }}
        >
          <UserRoundIcon aria-hidden /> Use my profile
        </Button>
      </div>
      {!open && <CollapsedSummary>{[header.name, header.email].filter(Boolean).join(" · ") || "No contact details yet"}</CollapsedSummary>}
      <div id="header-body" hidden={!open} className="flex flex-col gap-4">
      <HeaderFields header={header} onChange={set} />
      <p className="text-xs font-semibold text-pow-muted">
        Changes here apply to this resume only. Set the defaults for new resumes in{" "}
        <Link href="/settings" className="underline">
          Settings
        </Link>
        .
      </p>
      </div>
    </section>
  )
}

/** Name, headline, email, phone, location and links (resume and letter headers). */
export function HeaderFields({ header, onChange }: { header: ResumeHeader; onChange: (patch: Partial<ResumeHeader>) => void }) {
  const set = onChange
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <div key={f.key} className={`flex flex-col gap-1.5 ${f.key === "headline" ? "sm:col-span-2" : ""}`}>
            <Label htmlFor={`header-${f.key}`}>{f.label}</Label>
            <Input
              id={`header-${f.key}`}
              type={f.type}
              autoComplete={f.autoComplete}
              maxLength={MAX_LINE}
              value={header[f.key]}
              placeholder={f.key === "headline" ? "e.g. Product designer focused on accessible checkout flows" : undefined}
              onChange={(e) => set({ [f.key]: e.target.value })}
            />
          </div>
        ))}
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-bold">Links</legend>
        {header.links.map((link, i) => (
          <div key={i} className="flex items-end gap-2">
            <div className="flex flex-1 flex-col gap-1.5">
              <Label htmlFor={`header-link-${i}`} className="sr-only">
                Link {i + 1}
              </Label>
              <Input
                id={`header-link-${i}`}
                type="url"
                inputMode="url"
                maxLength={MAX_LINE}
                value={link.url}
                placeholder="https://"
                onChange={(e) =>
                  set({ links: header.links.map((l, j) => (j === i ? { ...l, url: e.target.value } : l)) })
                }
              />
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Remove link ${i + 1}`}
              onClick={() => set({ links: header.links.filter((_, j) => j !== i) })}
            >
              <XIcon aria-hidden />
            </Button>
          </div>
        ))}
        {header.links.length < 6 && (
          <Button
            variant="ghost"
            size="sm"
            className="self-start"
            onClick={() => {
              set({ links: [...header.links, { label: "", url: "" }] })
              requestAnimationFrame(() => document.getElementById(`header-link-${header.links.length}`)?.focus())
            }}
          >
            <PlusIcon aria-hidden /> Add a link
          </Button>
        )}
      </fieldset>
    </>
  )
}
