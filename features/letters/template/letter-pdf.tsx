import { Document, Page, Text, View } from "@react-pdf/renderer"

import { lookFor } from "@/features/resumes/template/designs"
import { PdfHeader, pdfStyles } from "@/features/resumes/template/pdf-parts"

import { printableParagraphs } from "../lib/build"
import type { LetterSnapshot } from "../lib/snapshot"

/**
 * The letter PDF: the chosen design's header (as on the resume), then a
 * plain business letter. Real text throughout, so it pastes and parses
 * cleanly. Fonts are registered by the caller (registerResumeFonts).
 */
export function LetterDocument({ letter, title }: { letter: LetterSnapshot; title: string }) {
  const look = lookFor(letter.design, letter.size)
  const l = look.letter
  const { recipient } = letter
  const recipientLines = [recipient.name, recipient.title, recipient.company, recipient.address].filter((r) => r.trim())
  const block = { marginBottom: l.betweenBlocks }
  return (
    <Document title={title} author={letter.header.name || undefined} creator="Piece of Work" producer="Piece of Work">
      <Page size="A4" style={pdfStyles(look, l.body, l.lineHeight, l.margin).page}>
        <PdfHeader header={letter.header} look={look} rule after={l.afterHeader} />
        {letter.date.trim() ? <Text style={block}>{letter.date}</Text> : null}
        {recipientLines.length > 0 ? (
          <View style={block}>
            {recipientLines.map((r, i) => (
              <Text key={i}>{r}</Text>
            ))}
          </View>
        ) : null}
        {letter.greeting.trim() ? <Text style={block}>{letter.greeting}</Text> : null}
        {printableParagraphs(letter).map((p) => (
          <Text key={p.id} style={{ marginBottom: l.betweenParagraphs }}>
            {p.text}
          </Text>
        ))}
        {/* Keep the sign-off with the name. */}
        <View wrap={false}>
          {letter.signOff.trim() ? <Text>{letter.signOff}</Text> : null}
          {letter.signature.trim() ? <Text style={{ marginTop: l.signatureGap }}>{letter.signature}</Text> : null}
        </View>
      </Page>
    </Document>
  )
}
