"use client"

import { useState, type ReactNode } from "react"
import { SaveIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { SaveStatus } from "@/lib/hooks/use-autosave"

/** Controls shared by the resume builder and the letter editor. */

/** One button of an Edit / Preview switch. */
export function ViewButton({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className="h-11 text-sm font-extrabold uppercase aria-pressed:bg-pow-black aria-pressed:text-pow-white focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-pow-red"
    >
      {children}
    </button>
  )
}

/** Autosave status, with Retry after a failed save. */
export function SaveIndicator({ status, error, onRetry }: { status: SaveStatus; error: string | null; onRetry: () => void }) {
  return (
    <div role="status" aria-live="polite" className="col-span-2 flex items-center gap-2 text-sm font-bold">
      {status === "error" ? (
        <>
          <span aria-hidden className="inline-block size-2.5 bg-pow-red" />
          <span>{error ?? "Not saved."}</span>
          <Button size="sm" variant="outline" onClick={onRetry}>
            Retry
          </Button>
        </>
      ) : (
        <span className="text-pow-dark-grey">
          {status === "saved" ? "All changes saved" : status === "saving" ? "Saving…" : "Unsaved changes"}
        </span>
      )}
    </div>
  )
}

/** Save version, with an optional note. `what` is "resume" or "letter". */
export function SaveVersion({ what, onSave }: { what: string; onSave: (note: string) => Promise<string | null> }) {
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (o) {
          setNote("")
          setError(null)
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <SaveIcon aria-hidden /> Save version
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl font-normal uppercase">Save a version</DialogTitle>
          <DialogDescription className="font-medium text-pow-dark-grey">
            Keeps a copy of the {what} as it is now. You can keep editing the draft afterwards.
          </DialogDescription>
        </DialogHeader>
        <form
          id="version-form"
          className="flex flex-col gap-2"
          onSubmit={async (e) => {
            e.preventDefault()
            setSaving(true)
            const message = await onSave(note)
            setSaving(false)
            if (message) setError(message)
            else setOpen(false)
          }}
        >
          <Label htmlFor="version-note">
            Note <span className="text-xs font-semibold text-pow-muted">(optional)</span>
          </Label>
          <Input
            id="version-note"
            value={note}
            maxLength={200}
            placeholder="e.g. Sent with the application"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "version-error" : undefined}
            onChange={(e) => setNote(e.target.value)}
          />
          {error && (
            <p id="version-error" className="flex items-start gap-2 text-sm font-bold">
              <span aria-hidden className="mt-1 inline-block size-2.5 shrink-0 bg-pow-red" />
              {error}
            </p>
          )}
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" form="version-form" disabled={saving}>
            {saving ? "Saving…" : "Save version"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
