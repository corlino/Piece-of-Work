import * as React from "react"
import { cn } from "cn"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-11 w-full min-w-0 border-2 border-pow-black bg-pow-white px-3 py-2 text-base font-medium transition-colors outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-bold file:text-foreground placeholder:text-muted-foreground focus-visible:border-pow-red focus-visible:shadow-[inset_0_0_0_1px_var(--pow-red)] disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-pow-off-white disabled:opacity-60 aria-invalid:border-pow-red aria-invalid:border-dashed md:text-sm",
        className
      )}
      {...props}
    />
  )
}

export { Input }
