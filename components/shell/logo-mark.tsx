import Image from "next/image"
import { cn } from "cn"

/**
 * The puzzle-piece hand mark. "black" is the solid piece for white surfaces;
 * "white" is the embossed white piece, for large decorative use on white.
 * Decorative by default: it always sits next to the "Piece of Work" name.
 */
export function LogoMark({
  variant = "black",
  className,
  priority,
}: {
  variant?: "black" | "white"
  className?: string
  priority?: boolean
}) {
  return (
    <Image
      src={variant === "black" ? "/brand/logo-mark.png" : "/brand/logo-mark-white.png"}
      alt=""
      width={278}
      height={384}
      priority={priority}
      className={cn("h-10 w-auto shrink-0", className)}
    />
  )
}
