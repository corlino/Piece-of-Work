"use client"

import { useEffect } from "react"
import Link from "next/link"

import { Button } from "@/components/ui/button"

/**
 * Catches an unexpected error inside the app, keeping the navigation around
 * it. Saved data isn't affected; the resume builder autosaves as you type.
 */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div role="alert" className="flex max-w-2xl flex-col items-start gap-4 border-3 border-pow-black bg-pow-white p-6 shadow-brutal md:p-8">
      <h1 className="font-display text-2xl uppercase md:text-3xl">Something went wrong</h1>
      <p className="font-medium text-pow-dark-grey">
        This page hit an unexpected error. What you saved before it happened is safe. Try again, and if it keeps
        happening, reload the page.
      </p>
      {error.digest && <p className="text-xs font-semibold text-pow-muted">Reference: {error.digest}</p>}
      <div className="flex flex-wrap gap-3">
        <Button onClick={reset}>Try again</Button>
        <Button asChild variant="outline">
          <Link href="/jobs">Go to the board</Link>
        </Button>
      </div>
    </div>
  )
}
