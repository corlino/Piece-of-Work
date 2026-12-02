const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" }

/** Decode HTML entities (named, decimal and hex). */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*|#39);/gi, (match, code: string) => {
    const lower = code.toLowerCase()
    if (lower.startsWith("#x")) return safeChar(parseInt(lower.slice(2), 16), match)
    if (lower.startsWith("#") && lower !== "#39") return safeChar(parseInt(lower.slice(1), 10), match)
    return ENTITIES[lower] ?? match
  })
}

function safeChar(code: number, fallback: string): string {
  return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : fallback
}

/**
 * Plain text from a posting's HTML. Greenhouse escapes its HTML once more
 * (`&lt;p&gt;`), so entities are decoded before and after the tags go.
 */
export function htmlToText(html: string | null | undefined): string {
  if (!html) return ""
  let text = html
  if (/&lt;\/?[a-z]/i.test(text)) text = decodeEntities(text)
  text = text
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|ul|ol|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, " ")
  return decodeEntities(text)
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

/** Longest description stored per posting. */
export const DESCRIPTION_LIMIT = 12_000

export function clip(text: string, limit: number): string {
  return text.length > limit ? `${text.slice(0, limit - 1).trimEnd()}…` : text
}
