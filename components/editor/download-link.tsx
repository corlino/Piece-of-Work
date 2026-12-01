"use client"

import type { ComponentProps } from "react"
import { toast } from "sonner"

import { isStandalone, shareFile } from "@/lib/share-file"

/**
 * A link that downloads a file. In the Home Screen app it opens the share
 * sheet instead, since downloads there lose the app's sign-in (lib/share-file.ts).
 */
export function DownloadLink({ href, onClick, ...props }: ComponentProps<"a"> & { href: string }) {
  return (
    <a
      href={href}
      download
      {...props}
      onClick={(e) => {
        onClick?.(e)
        if (e.defaultPrevented || !isStandalone()) return
        e.preventDefault()
        void shareFile(href).then((outcome) => {
          if (outcome === "failed") toast.error("Couldn't get the file. Try again.")
          if (outcome === "unsupported") window.location.href = href
        })
      }}
    />
  )
}
