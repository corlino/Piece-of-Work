import { cn } from "cn"

type EmptyStateProps = {
  /** One or two oversized letters used as the cropped graphic motif. */
  glyph: string
  title: string
  children?: React.ReactNode
  className?: string
}

/**
 * Empty states are one of the places the style guide (10.2) allows the
 * oversized, cropped red letterforms. Never use this behind dense content.
 */
export function EmptyState({ glyph, title, children, className }: EmptyStateProps) {
  return (
    <section
      className={cn(
        "relative isolate overflow-hidden border-2 border-pow-black bg-pow-white p-6 pb-32 md:p-12 md:pr-80",
        className
      )}
    >
      <span
        aria-hidden
        className="font-display pointer-events-none absolute -right-4 -bottom-12 -z-10 text-[11rem] leading-none text-pow-red select-none md:-right-6 md:-bottom-24 md:text-[22rem]"
      >
        {glyph}
      </span>
      <div className="max-w-md">
        <h2 className="text-2xl font-extrabold">{title}</h2>
        {children && <div className="mt-3 text-base font-medium">{children}</div>}
      </div>
    </section>
  )
}
