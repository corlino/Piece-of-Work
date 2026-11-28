import * as React from "react"
import { ChevronDownIcon } from "lucide-react"
import { cn } from "cn"

/**
 * A styled native <select>. Native selects work best with forms, keyboards,
 * screen readers and phones, and allow an empty "none" option.
 */
function NativeSelect({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <div className={cn("relative", className)}>
      <select
        data-slot="native-select"
        className="h-11 w-full appearance-none border-2 border-pow-black bg-pow-white py-2 pr-10 pl-3 text-base font-medium outline-none focus-visible:border-pow-red focus-visible:shadow-[inset_0_0_0_1px_var(--pow-red)] disabled:opacity-60 aria-invalid:border-dashed aria-invalid:border-pow-red md:text-sm"
        {...props}
      >
        {children}
      </select>
      <ChevronDownIcon
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2"
      />
    </div>
  )
}

export { NativeSelect }
