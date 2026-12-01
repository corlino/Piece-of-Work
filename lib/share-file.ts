"use client"

import { toast } from "sonner"

/**
 * Downloads in the Home Screen app (iPhone, "standalone"). There, a link
 * that opens a new tab or downloads a file goes to a Safari sheet that
 * doesn't have the app's sign-in, so the route would answer "sign in
 * first". Instead the app fetches the file itself (a PDF, the data export)
 * and hands it to the share sheet (Save to Files, Mail, AirDrop, Print).
 */

export function isStandalone(): boolean {
  if (typeof window === "undefined") return false
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true
}

function fileName(disposition: string | null): string {
  const star = /filename\*=UTF-8''([^;]+)/i.exec(disposition ?? "")
  if (star) {
    try {
      return decodeURIComponent(star[1])
    } catch {
      // Fall through to the plain name.
    }
  }
  return /filename="([^"]+)"/i.exec(disposition ?? "")?.[1] ?? "download"
}

export type ShareOutcome = "shared" | "cancelled" | "failed" | "unsupported"

/** Fetch a download route and open the share sheet with the file. */
export async function shareFile(url: string): Promise<ShareOutcome> {
  if (typeof navigator.share !== "function") return "unsupported"
  let file: File
  try {
    const res = await fetch(url, { credentials: "same-origin" })
    if (!res.ok) return "failed"
    const blob = await res.blob()
    file = new File([blob], fileName(res.headers.get("Content-Disposition")), { type: blob.type || "application/octet-stream" })
  } catch {
    return "failed"
  }
  if (navigator.canShare && !navigator.canShare({ files: [file] })) return "unsupported"
  const share = () => navigator.share({ files: [file], title: file.name })
  try {
    await share()
    return "shared"
  } catch (error) {
    if (!(error instanceof DOMException)) return "failed"
    if (error.name === "AbortError") return "cancelled"
    // The share sheet needs a recent tap, and making the PDF can take longer than iOS allows.
    if (error.name === "NotAllowedError") {
      toast("Your file is ready.", { duration: 15_000, action: { label: "Share", onClick: () => void share().catch(() => undefined) } })
      return "shared"
    }
    return "failed"
  }
}
