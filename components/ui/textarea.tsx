import * as React from "react"
import { cn } from "cn"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-24 w-full border-2 border-pow-black bg-pow-white px-3 py-2 text-base font-medium transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-pow-red focus-visible:shadow-[inset_0_0_0_1px_var(--pow-red)] disabled:cursor-not-allowed disabled:bg-pow-off-white disabled:opacity-60 aria-invalid:border-pow-red aria-invalid:border-dashed md:text-sm",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
