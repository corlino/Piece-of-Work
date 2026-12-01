"use client"

import { useId, useState } from "react"
import { useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { DownloadIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"

import { DownloadLink } from "@/components/editor/download-link"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

import { DELETE_CONFIRMATION } from "../lib/tables"

/** Settings › Your data (PL-02, PL-03): export everything, or delete it all. */
export function YourData() {
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="export-heading" className="flex flex-col items-start gap-2">
        <h3 id="export-heading" className="text-base font-extrabold">
          Export
        </h3>
        <p className="text-sm font-medium text-pow-dark-grey">
          One JSON file with your jobs and their history, your Panopticon library, resumes and every saved version, AI
          analyses and critiques, synonyms and settings. Keep it as a backup.
        </p>
        <Button asChild variant="outline">
          <DownloadLink href="/api/export">
            <DownloadIcon aria-hidden /> Export all data
          </DownloadLink>
        </Button>
      </section>
      <section aria-labelledby="delete-heading" className="flex flex-col items-start gap-2 border-t-2 border-pow-black pt-6">
        <h3 id="delete-heading" className="text-base font-extrabold">
          Delete
        </h3>
        <p className="text-sm font-medium text-pow-dark-grey">
          Removes everything you&apos;ve stored. This can&apos;t be undone, so export first.
        </p>
        <DeleteAllData />
      </section>
    </div>
  )
}

function DeleteAllData() {
  const id = useId()
  const router = useRouter()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState("")
  const [account, setAccount] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const confirmed = typed.trim() === DELETE_CONFIRMATION

  const reset = () => {
    setTyped("")
    setAccount(false)
    setError(null)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!confirmed || pending) return
    setPending(true)
    setError(null)
    try {
      const res = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: DELETE_CONFIRMATION, account }),
      })
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        setError(body.error ?? "Couldn't delete your data. Try again.")
        return
      }
      if (account) {
        // Signed out on the server; drop cached data and leave the app.
        queryClient.clear()
        router.replace("/login")
        return
      }
      setOpen(false)
      reset()
      await queryClient.invalidateQueries()
      router.refresh()
      toast.success("All your data was deleted.")
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.")
    } finally {
      setPending(false)
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return
        setOpen(next)
        if (!next) reset()
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant="destructive">
          <Trash2Icon aria-hidden /> Delete all data
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete all your data?</AlertDialogTitle>
            <AlertDialogDescription className="font-medium text-pow-dark-grey">
              Every job, library entry, skill, resume, saved version, AI analysis and setting is removed for good.
              There is no undo and no backup on our side.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <label className="flex items-start gap-3 text-sm font-semibold">
            <input
              type="checkbox"
              className="mt-0.5 size-5 shrink-0 accent-pow-red"
              checked={account}
              onChange={(e) => setAccount(e.target.checked)}
            />
            <span>
              Also delete my sign-in account
              <span className="block text-xs font-medium text-pow-dark-grey">
                You&apos;d need to create the user again in Supabase to use the app.
              </span>
            </span>
          </label>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={id}>Type {DELETE_CONFIRMATION} to confirm</Label>
            <Input
              id={id}
              value={typed}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              aria-describedby={error ? `${id}-error` : undefined}
              onChange={(e) => setTyped(e.target.value)}
            />
          </div>
          {error && (
            <p id={`${id}-error`} role="alert" className="flex items-start gap-2 text-sm font-bold">
              <span aria-hidden className="mt-1 inline-block size-2.5 shrink-0 bg-pow-red" />
              {error}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Keep my data</AlertDialogCancel>
            <Button type="submit" variant="destructive" disabled={!confirmed || pending}>
              {pending ? "Deleting…" : account ? "Delete data and account" : "Delete all data"}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  )
}
