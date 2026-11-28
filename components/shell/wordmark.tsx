import Link from "next/link"
import { cn } from "cn"

/**
 * Red text only passes contrast at large sizes (style guide 13.1), so the
 * stacked wordmark uses red type, and the compact one, for small bars,
 * puts black type on a red block instead.
 */
export function Wordmark({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <Link
      href="/jobs"
      className={cn(
        "font-display inline-block tracking-tight uppercase outline-offset-4",
        compact ? "text-lg leading-none" : "text-2xl leading-[0.9]",
        className
      )}
    >
      {compact ? (
        <>
          Piece of <span className="bg-pow-red px-1">Work</span>
        </>
      ) : (
        <>
          Piece of
          <br />
          <span className="text-pow-red">Work</span>
        </>
      )}
    </Link>
  )
}
