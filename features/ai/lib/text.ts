/** One spelling of a job description, so the cache and the "changed" check agree. */
export function normalizeJobDescription(text: string): string {
  return text.replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim()
}
