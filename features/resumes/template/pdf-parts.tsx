import { Fragment, type ReactNode } from "react"
import { Link, StyleSheet, Text, View } from "@react-pdf/renderer"

import type { ResumeHeader } from "../lib/snapshot"

import { contactParts } from "./contact"
import type { Look } from "./designs"
import { FONT } from "./tokens"

/** Styles shared by the resume and letter PDFs for one design and size. */
export function pdfStyles(look: Look, body = look.font.body, lineHeight = look.lineHeight, margin = look.margin) {
  const c = look.color
  return StyleSheet.create({
    page: {
      padding: margin,
      fontFamily: FONT.family,
      fontSize: body,
      lineHeight,
      color: c.text,
      // No ligatures: an "ff" glyph extracts as "f" in some ATS parsers ("drop-of").
      fontFeatureSettings: { liga: 0, clig: 0 },
    },
    header: { alignItems: look.align === "center" ? "center" : "flex-start" },
    name: {
      fontSize: look.font.name,
      fontWeight: look.nameWeight,
      lineHeight: 1.1,
      color: c.name,
      letterSpacing: look.nameTracking,
      textTransform: look.nameUpper ? "uppercase" : "none",
    },
    headline: {
      fontSize: look.font.headline,
      fontWeight: look.headlineWeight,
      color: c.headline,
      textTransform: look.headlineUpper ? "uppercase" : "none",
      letterSpacing: look.headlineUpper ? look.space.headingTracking : 0,
      marginTop: 3,
    },
    contact: { fontSize: look.font.contact, color: c.muted, marginTop: 4, textAlign: look.align },
    contactLink: { color: c.muted, textDecoration: "underline" },
    headerRule: { borderBottomWidth: look.space.rule, borderBottomColor: c.rule, marginTop: look.space.headerRule },
  })
}

/** Name, headline and contact line, with the links clickable. */
export function PdfHeader({ header, look, rule, after }: { header: ResumeHeader; look: Look; rule: boolean; after: number }) {
  const s = pdfStyles(look)
  const contact = contactParts(header)
  if (!header.name && !header.headline && contact.length === 0) return null
  return (
    <View style={{ marginBottom: after }}>
      <View style={s.header}>
        {header.name ? <Text style={s.name}>{header.name}</Text> : null}
        {header.headline ? <Text style={s.headline}>{header.headline}</Text> : null}
        {contact.length > 0 ? (
          <Text style={s.contact}>
            {contact.map((p, i) => (
              <Fragment key={i}>
                {i > 0 ? `  ${look.separator}  ` : null}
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
      </View>
      {rule ? <View style={s.headerRule} /> : null}
    </View>
  )
}

/** A section heading in the design's style, kept with the start of its content. */
export function PdfHeading({ look, children }: { look: Look; children: ReactNode }) {
  const text = {
    fontSize: look.font.heading,
    fontWeight: 700 as const,
    color: look.color.heading,
    textTransform: "uppercase" as const,
    letterSpacing: look.space.headingTracking,
  }
  if (look.headingStyle === "rule-after")
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: look.space.afterHeading }} minPresenceAhead={40}>
        <Text style={text}>{children}</Text>
        <View style={{ flex: 1, borderBottomWidth: look.space.rule, borderBottomColor: look.color.rule }} />
      </View>
    )
  const style =
    look.headingStyle === "bar"
      ? { ...text, borderLeftWidth: look.space.bar, borderLeftColor: look.color.bullet, paddingLeft: 6, marginBottom: look.space.afterHeading }
      : { ...text, borderBottomWidth: look.space.rule, borderBottomColor: look.color.rule, paddingBottom: 2, marginBottom: look.space.afterHeading }
  return (
    <Text style={style} minPresenceAhead={40}>
      {children}
    </Text>
  )
}
