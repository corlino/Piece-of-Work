"use client"

import { Fragment } from "react"

import { A4Page, PreviewLink, pt } from "@/components/editor/a4-page"
import { contactParts } from "@/features/resumes/template/contact"
import { COLOR, FONT, PAGE } from "@/features/resumes/template/tokens"

import { printableParagraphs } from "../lib/build"
import type { LetterSnapshot } from "../lib/snapshot"
import { LETTER } from "../template/tokens"

/** The HTML twin of the letter-v1 PDF, built from the same tokens. */
export function LetterPreview({ letter, label = "Letter preview" }: { letter: LetterSnapshot; label?: string }) {
  const { header, recipient } = letter
  const contact = contactParts(header)
  const recipientLines = [recipient.name, recipient.title, recipient.company, recipient.address].filter((l) => l.trim())
  const paragraphs = printableParagraphs(letter)
  const block = { marginBottom: pt(LETTER.betweenBlocks) }

  return (
    <A4Page
      label={label}
      style={{
        padding: `${pt(PAGE.margin)} ${pt(PAGE.margin + LETTER.extraMargin)}`,
        fontSize: pt(LETTER.body),
        lineHeight: LETTER.lineHeight,
      }}
    >
      {(header.name || contact.length > 0) && (
        <header>
          {header.name && <p style={{ fontSize: pt(FONT.name), fontWeight: 700, lineHeight: 1.1 }}>{header.name}</p>}
          {header.headline && <p style={{ fontSize: pt(FONT.headline), marginTop: pt(2) }}>{header.headline}</p>}
          {contact.length > 0 && (
            <p style={{ fontSize: pt(FONT.contact), color: COLOR.muted, marginTop: pt(4) }}>
              {contact.map((p, i) => (
                <Fragment key={i}>
                  {i > 0 && "  |  "}
                  {p.href ? <PreviewLink href={p.href}>{p.text}</PreviewLink> : p.text}
                </Fragment>
              ))}
            </p>
          )}
          <div
            aria-hidden
            style={{ borderBottom: `0.75pt solid ${COLOR.rule}`, marginTop: pt(10), marginBottom: pt(LETTER.afterHeader) }}
          />
        </header>
      )}
      {letter.date.trim() && <p style={block}>{letter.date}</p>}
      {recipientLines.length > 0 && (
        <p style={block}>
          {recipientLines.map((l, i) => (
            <Fragment key={i}>
              {i > 0 && <br />}
              {l}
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
          <p key={p.id} style={{ marginBottom: pt(LETTER.betweenParagraphs), whiteSpace: "pre-line" }}>
            {p.text}
          </p>
        ))
      )}
      {letter.signOff.trim() && <p>{letter.signOff}</p>}
      {letter.signature.trim() && <p style={{ marginTop: pt(LETTER.signatureGap) }}>{letter.signature}</p>}
    </A4Page>
  )
}
