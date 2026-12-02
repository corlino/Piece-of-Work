import "server-only"

import { isIP } from "node:net"

import type { SupabaseClient } from "@supabase/supabase-js"

import { usingFakeAI } from "@/features/ai/server/call-ai"
import type { Database } from "@/lib/supabase/database.types"

import { combineDetails, detailsFromHtml, NO_DETAILS, type JobDetails } from "../lib/details"
import { clip, htmlToText } from "../lib/text"

const TIMEOUT_MS = 8_000
const MAX_BYTES = 2_000_000
const MAX_REDIRECTS = 4

/**
 * Only public web addresses: the posting's link is stored data, so it could
 * point anywhere, and the server must not be talked into fetching its own
 * network.
 */
export function isPublicUrl(raw: string): boolean {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return false
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return false
  if (url.username || url.password) return false
  if (url.port && url.port !== "443" && url.port !== "80") return false
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "")
  if (isIP(host)) return false
  if (!host.includes(".")) return false
  return !/(^|\.)(localhost|local|internal|intranet|home|lan|corp)$/.test(host)
}

async function readLimited(res: Response): Promise<string> {
  if (!res.body) return ""
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  while (size < MAX_BYTES) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    size += value.byteLength
  }
  await reader.cancel().catch(() => undefined)
  return new TextDecoder().decode(Buffer.concat(chunks).subarray(0, MAX_BYTES))
}

/** The posting page's HTML, following redirects only to public addresses; null when it can't be read. */
export async function fetchPage(start: string): Promise<string | null> {
  let url = start
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isPublicUrl(url)) return null
    const res = await fetch(url, {
      redirect: "manual",
      signal,
      cache: "no-store",
      headers: { Accept: "text/html,application/xhtml+xml", "User-Agent": "Mozilla/5.0 (compatible; PieceOfWork/1.0; personal job inbox)" },
    })
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get("location")
      if (!next) return null
      url = new URL(next, url).toString()
      continue
    }
    if (!res.ok || !/html/i.test(res.headers.get("content-type") ?? "")) return null
    return readLimited(res)
  }
  return null
}

/**
 * Fields for the job made from an inbox posting (PRD 3.8): the posting's
 * page is read once, when it is added, for pay, employment type, closing
 * date, location and the full description. A page that can't be read
 * leaves what the feed gave.
 */
export async function postingDetails(supabase: SupabaseClient<Database>, itemId: string): Promise<JobDetails | null> {
  const { data: item, error } = await supabase
    .from("inbox_items")
    .select("title, url, location, remote, description, salary")
    .eq("id", itemId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!item) return null

  let html: string | null = null
  // End-to-end tests don't reach the network.
  if (!usingFakeAI()) {
    html = await fetchPage(item.url).catch((e) => {
      console.error("[inbox] couldn't read the posting page", e instanceof Error ? e.message : e)
      return null
    })
  }
  const page = html ? detailsFromHtml(html) : NO_DETAILS
  const pageText = html ? clip(htmlToText(html), 60_000) : null
  return combineDetails(item, page, pageText)
}
