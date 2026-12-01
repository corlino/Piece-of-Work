import { Fragment } from "react"
import { Document, Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer"

import { contactParts } from "@/features/resumes/template/contact"
import { COLOR, FONT, PAGE } from "@/features/resumes/template/tokens"

import { printableParagraphs } from "../lib/build"
import type { LetterSnapshot } from "../lib/snapshot"

import { LETTER } from "./tokens"

/**
 * The letter-v1 PDF: the resume's typeface and header, then a plain
 * business letter. Real text throughout, so it pastes and parses cleanly.
 * Fonts are registered by the caller (registerResumeFonts).
 */

const s = StyleSheet.create({
  page: {
    paddingTop: PAGE.margin,
    paddingBottom: PAGE.margin,
    paddingHorizontal: PAGE.margin + LETTER.extraMargin,
    fontFamily: FONT.family,
    fontSize: LETTER.body,
    lineHeight: LETTER.lineHeight,
    color: COLOR.text,
    fontFeatureSettings: { liga: 0, clig: 0 },
  },
  name: { fontSize: FONT.name, fontWeight: 700, lineHeight: 1.1 },
  headline: { fontSize: FONT.headline, marginTop: 2 },
  contact: { fontSize: FONT.contact, color: COLOR.muted, marginTop: 4 },
  contactLink: { color: COLOR.muted, textDecoration: "underline" },
  rule: { borderBottomWidth: 0.75, borderBottomColor: COLOR.rule, marginTop: 10, marginBottom: LETTER.afterHeader },
  block: { marginBottom: LETTER.betweenBlocks },
  paragraph: { marginBottom: LETTER.betweenParagraphs },
  signature: { marginTop: LETTER.signatureGap },
})

export function LetterDocument({ letter, title }: { letter: LetterSnapshot; title: string }) {
  const { header, recipient } = letter
  const contact = contactParts(header)
  const recipientLines = [recipient.name, recipient.title, recipient.company, recipient.address].filter((l) => l.trim())
  return (
    <Document title={title} author={header.name || undefined} creator="Piece of Work" producer="Piece of Work">
      <Page size="A4" style={s.page}>
        {(header.name || contact.length > 0) && (
          <View>
            {header.name ? <Text style={s.name}>{header.name}</Text> : null}
            {header.headline ? <Text style={s.headline}>{header.headline}</Text> : null}
            {contact.length > 0 ? (
              <Text style={s.contact}>
                {contact.map((p, i) => (
                  <Fragment key={i}>
                    {i > 0 ? "  |  " : null}
                    {p.href ? (
                      <Link src={p.href} style={s.contactLink}>
                        {p.text}
                      </Link>
                    ) : (
                      p.text
                    )}
                  </Fragment>
                ))}
              </Text>
            ) : null}
            <View style={s.rule} />
          </View>
        )}
        {letter.date.trim() ? <Text style={s.block}>{letter.date}</Text> : null}
        {recipientLines.length > 0 ? (
          <View style={s.block}>
            {recipientLines.map((l, i) => (
              <Text key={i}>{l}</Text>
            ))}
          </View>
        ) : null}
        {letter.greeting.trim() ? <Text style={s.block}>{letter.greeting}</Text> : null}
        {printableParagraphs(letter).map((p) => (
          <Text key={p.id} style={s.paragraph}>
            {p.text}
          </Text>
        ))}
        {/* Keep the sign-off with the name. */}
        <View wrap={false}>
          {letter.signOff.trim() ? <Text>{letter.signOff}</Text> : null}
          {letter.signature.trim() ? <Text style={s.signature}>{letter.signature}</Text> : null}
        </View>
      </Page>
    </Document>
  )
}
