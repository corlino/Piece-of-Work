import Link from "next/link"
import { cn } from "cn"

import { LogoMark } from "./logo-mark"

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
        "font-display inline-flex items-center gap-2.5 tracking-tight uppercase outline-offset-4",
        compact ? "text-lg leading-none" : "text-2xl leading-[0.9]",
        className
      )}
    >
      <LogoMark priority className={compact ? "h-8" : "h-12"} />
      {compact ? (
        <span>
          Piece of <span className="bg-pow-red px-1">Work</span>
        </span>
      ) : (
        <span>
          Piece of
          <br />
          <span className="text-pow-red">Work</span>
        </span>
      )}
    </Link>
  )
}
