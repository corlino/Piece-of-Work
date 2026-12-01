import { headerFromProfile, newId, pdfFileName } from "@/features/resumes/lib/build"

import { emptyLetter, type LetterParagraph, type LetterSnapshot, type ParagraphRole } from "./snapshot"

/**
 * Pure helpers that build and change a letter snapshot. Nothing is mutated,
 * so React state and query caches stay safe.
 */

type Profile = Parameters<typeof headerFromProfile>[0]
type JobLike = { title: string; company: string } | null

/** "December 1, 2026" in the person's locale-neutral long form. */
export function letterDate(now = new Date()): string {
  return now.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
}

export function paragraph(role: ParagraphRole, text = ""): LetterParagraph {
  return { id: newId(), role, text, sources: [], edited: false }
}

/**
 * A new letter: the profile as the header, today's date, the job's company
 * as the recipient, and an opening, two body paragraphs and a closing with
 * prompts to replace (the AI draft fills these in, once it exists).
 */
export function initialLetter(profile: Profile, job: JobLike, now = new Date()): LetterSnapshot {
  const header = headerFromProfile(profile)
  return {
    ...emptyLetter(),
    header,
    date: letterDate(now),
    recipient: { name: "", title: "", company: job?.company ?? "", address: "" },
    greeting: "Dear Hiring Manager,",
    paragraphs: [paragraph("opening"), paragraph("body"), paragraph("body"), paragraph("closing")],
    signOff: "Sincerely,",
    signature: header.name,
  }
}

export function suggestedLetterTitle(job: JobLike): string {
  return job ? `${job.title} – ${job.company} cover letter` : ""
}

/** Paragraphs that print: blank ones are left out of the PDF and the copied text. */
export function printableParagraphs(letter: LetterSnapshot): LetterParagraph[] {
  return letter.paragraphs.filter((p) => p.text.trim())
}

/** The sender's contact line, as plain text pieces. */
function contactLine(letter: LetterSnapshot): string {
  const h = letter.header
  return [h.email, h.phone, h.location, ...h.links.map((l) => l.url)]
    .map((p) => p.trim())
    .filter(Boolean)
    .join(" | ")
}

/**
 * The whole letter as plain text, for pasting into an application form.
 * Paragraphs are separated by a blank line; empty parts are left out.
 */
export function letterText(letter: LetterSnapshot, { includeHeader = true } = {}): string {
  const r = letter.recipient
  const blocks: string[] = []
  if (includeHeader) {
    const header = [letter.header.name, contactLine(letter)].map((s) => s.trim()).filter(Boolean)
    if (header.length) blocks.push(header.join("\n"))
    if (letter.date.trim()) blocks.push(letter.date.trim())
    const recipient = [r.name, r.title, r.company, r.address].map((s) => s.trim()).filter(Boolean)
    if (recipient.length) blocks.push(recipient.join("\n"))
  }
  if (letter.greeting.trim()) blocks.push(letter.greeting.trim())
  for (const p of printableParagraphs(letter)) blocks.push(p.text.trim())
  const close = [letter.signOff, letter.signature].map((s) => s.trim()).filter(Boolean)
  if (close.length) blocks.push(close.join("\n"))
  return blocks.join("\n\n")
}

/** Words in the paragraphs (what length guidance refers to). */
export function wordCount(letter: LetterSnapshot): number {
  return printableParagraphs(letter).reduce((n, p) => n + (p.text.trim().match(/\S+/g)?.length ?? 0), 0)
}

export function letterFileName(title: string, versionNo?: number): string {
  return pdfFileName(title || "Cover letter", versionNo)
}
