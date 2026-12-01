import { cn } from "cn"

type PageHeaderProps = {
  /** Small uppercase label above the title, e.g. the module name. */
  eyebrow?: string
  title: string
  description?: string
  actions?: React.ReactNode
  className?: string
}

export function PageHeader({ eyebrow, title, description, actions, className }: PageHeaderProps) {
  return (
    <header
      className={cn(
        "flex flex-col gap-4 border-b-3 border-pow-black pb-4 sm:flex-row sm:pb-6 sm:items-end sm:justify-between",
        className
      )}
    >
      <div className="min-w-0">
        {eyebrow && (
          <p className="mb-2 text-xs font-bold tracking-widest uppercase">
            <span className="mr-2 inline-block size-2.5 bg-pow-red align-middle" aria-hidden />
            {eyebrow}
          </p>
        )}
        <h1 className="font-display text-3xl leading-[0.95] tracking-tight uppercase sm:text-4xl md:text-5xl">
          {title}
        </h1>
        {/* Phones skip the description so the content starts on the first screen. */}
        {description && (
          <p className="mt-3 hidden max-w-prose sm:block text-base font-medium text-pow-dark-grey">{description}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-3">{actions}</div>}
    </header>
  )
}
