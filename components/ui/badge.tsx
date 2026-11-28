import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

/*
 * Style guide 7.4: rectangular, square-cornered, uppercase labels.
 * Always carry text — never colour alone.
 */
const badgeVariants = cva(
  "group/badge inline-flex h-6 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden border-2 border-pow-black px-2 text-[11px] font-bold tracking-wide whitespace-nowrap uppercase focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pow-black [&>svg]:pointer-events-none [&>svg]:size-3.5!",
  {
    variants: {
      variant: {
        /* ESSENTIAL, AI SUGGESTED, active status */
        default: "bg-pow-red text-pow-black",
        /* OFFERED, REJECTED, strong labels */
        solid: "bg-pow-black text-pow-white",
        /* PREFERRED, SUPPORTING, neutral labels */
        outline: "bg-pow-white text-pow-black",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span"

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
