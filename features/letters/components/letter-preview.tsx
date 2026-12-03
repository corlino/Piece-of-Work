"use client"

import { Fragment } from "react"

import { A4Page, pt } from "@/components/editor/a4-page"
import { PreviewHeader } from "@/features/resumes/components/preview-parts"
import { lookFor } from "@/features/resumes/template/designs"

import { printableParagraphs } from "../lib/build"
import type { LetterSnapshot } from "../lib/snapshot"

/** The HTML twin of the letter PDF, built from the same design measurements. */
export function LetterPreview({ letter, label = "Letter preview" }: { letter: LetterSnapshot; label?: string }) {
  const { recipient } = letter
  const look = lookFor(letter.design, letter.size)
  const l = look.letter
  const recipientLines = [recipient.name, recipient.title, recipient.company, recipient.address].filter((r) => r.trim())
  const paragraphs = printableParagraphs(letter)
  const block = { marginBottom: pt(l.betweenBlocks) }

  return (
    <A4Page label={label} style={{ padding: pt(l.margin), fontSize: pt(l.body), lineHeight: l.lineHeight, color: look.color.text }}>
      <PreviewHeader header={letter.header} look={look} rule after={l.afterHeader} />
      {letter.date.trim() && <p style={block}>{letter.date}</p>}
      {recipientLines.length > 0 && (
        <p style={block}>
          {recipientLines.map((r, i) => (
            <Fragment key={i}>
              {i > 0 && <br />}
              {r}
            </Fragment>
          ))}
        </p>
      )}
      {letter.greeting.trim() && <p style={block}>{letter.greeting}</p>}
      {paragraphs.length === 0 ? (
        <p className="font-sans text-sm font-semibold text-pow-muted" style={block}>
          Write the paragraphs on the left and they appear here as they will in the PDF.
        </p>
      ) : (
        paragraphs.map((p) => (
          <p key={p.id} style={{ marginBottom: pt(l.betweenParagraphs), whiteSpace: "pre-line" }}>
            {p.text}
          </p>
        ))
      )}
      {letter.signOff.trim() && <p>{letter.signOff}</p>}
      {letter.signature.trim() && <p style={{ marginTop: pt(l.signatureGap) }}>{letter.signature}</p>}
    </A4Page>
  )
}
