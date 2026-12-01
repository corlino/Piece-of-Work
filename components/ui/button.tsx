import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

/*
 * Style guide 7.1. Hover shifts the button 2px down-right and shrinks the
 * shadow to match, so it reads as being pressed; active removes the shadow.
 * Focus is a black outline offset 2px outside the border.
 */
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-2 border-2 border-pow-black font-bold whitespace-nowrap transition-[translate,box-shadow,background-color] outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pow-black disabled:pointer-events-none disabled:opacity-40 disabled:shadow-none disabled:[text-decoration:line-through] aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-brutal hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-brutal-sm active:translate-x-1 active:translate-y-1 active:shadow-none",
        outline:
          "bg-pow-white text-pow-black shadow-brutal hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-brutal-sm active:translate-x-1 active:translate-y-1 active:shadow-none",
        secondary:
          "bg-pow-white text-pow-black hover:bg-pow-off-white aria-expanded:bg-pow-off-white",
        destructive:
          "bg-pow-black text-pow-white shadow-brutal hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-brutal-sm active:translate-x-1 active:translate-y-1 active:shadow-none",
        ghost:
          "border-transparent bg-transparent hover:border-pow-black hover:bg-pow-off-white aria-expanded:border-pow-black",
        link: "border-transparent text-pow-black underline decoration-2 underline-offset-4 hover:decoration-pow-red",
      },
      // Small sizes grow to 40px on phones, where they're tapped (style guide 11.1).
      size: {
        sm: "h-10 px-3 md:h-8 text-sm [&_svg:not([class*='size-'])]:size-4",
        default: "h-10 px-4 text-sm",
        lg: "h-12 px-6 text-base",
        icon: "size-10",
        "icon-sm": "size-10 md:size-8 [&_svg:not([class*='size-'])]:size-4",
        "icon-lg": "size-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
