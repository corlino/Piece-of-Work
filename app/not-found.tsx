import type { Metadata } from "next"
import Link from "next/link"

import { Button } from "@/components/ui/button"

export const metadata: Metadata = { title: "Page not found" }

/** Shown for any URL that doesn't match a page. */
export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-start justify-center gap-6 bg-pow-off-white px-6 py-16 md:px-16">
      <p aria-hidden className="font-display text-[7rem] leading-none tracking-tighter text-pow-red md:text-[10rem]">
        404
      </p>
      <h1 className="font-display text-3xl uppercase md:text-5xl">This page doesn&apos;t exist</h1>
      <p className="max-w-prose font-medium text-pow-dark-grey">
        The link may be old or mistyped. Everything you&apos;ve saved is still where you left it.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <Link href="/jobs">Go to the Job Watch board</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/resumes">Resumes</Link>
        </Button>
      </div>
    </main>
  )
}
