import { Document, Font, Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer"

import { printableSections } from "../lib/build"
import type { ResumeEntry, ResumeSection, ResumeSnapshot } from "../lib/snapshot"

import { contactParts, displayUrl, entryHeading, entrySubtitle, safeHref } from "./contact"
import { COLOR, FONT, FONT_FILES, PAGE, SPACE } from "./tokens"

let registeredFrom: string | null = null

/** Register the bundled font once per server process. `dir` is a folder or URL holding the files. */
export function registerResumeFonts(dir: string) {
  if (registeredFrom === dir) return
  Font.register({
    family: FONT.family,
    fonts: FONT_FILES.map((f) => ({ src: `${dir}/${f.file}`, fontWeight: f.fontWeight, fontStyle: f.fontStyle })),
  })
  // Long URLs and words wrap at the page edge instead of hyphenating oddly.
  Font.registerHyphenationCallback((word) => [word])
  registeredFrom = dir
}

const s = StyleSheet.create({
  page: {
    paddingTop: PAGE.margin,
    paddingBottom: PAGE.margin,
    paddingHorizontal: PAGE.margin,
    fontFamily: FONT.family,
    fontSize: FONT.body,
    lineHeight: FONT.lineHeight,
    color: COLOR.text,
    // No ligatures: an "ff" glyph extracts as "f" in some ATS parsers ("drop-of").
    fontFeatureSettings: { liga: 0, clig: 0 },
  },
  name: { fontSize: FONT.name, fontWeight: 700, lineHeight: 1.1 },
  headline: { fontSize: FONT.headline, marginTop: 2 },
  contact: { fontSize: FONT.contact, color: COLOR.muted, marginTop: 4 },
  header: { marginBottom: SPACE.afterHeader },
  section: { marginTop: SPACE.beforeSection },
  heading: {
    fontSize: FONT.heading,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    borderBottomWidth: SPACE.ruleWidth,
    borderBottomColor: COLOR.rule,
    paddingBottom: 2,
    marginBottom: SPACE.afterHeading,
  },
  entry: { marginBottom: SPACE.betweenEntries },
  entryTop: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  entryTitle: { fontSize: FONT.title, fontWeight: 600, flexShrink: 1 },
  dates: { fontSize: FONT.small, flexShrink: 0 },
  subtitle: { fontSize: FONT.small, fontStyle: "italic", color: COLOR.muted },
  paragraph: { marginTop: 2 },
  bullet: { flexDirection: "row", marginTop: SPACE.betweenBullets },
  bulletMark: { width: SPACE.bulletIndent },
  bulletText: { flex: 1 },
  small: { fontSize: FONT.small, marginTop: 2 },
  link: { color: COLOR.text, textDecoration: "none" },
})

export function ResumeDocument({ snapshot, title }: { snapshot: ResumeSnapshot; title: string }) {
  const { header } = snapshot
  const contact = contactParts(header)
  return (
    <Document title={title} author={header.name || undefined} creator="Piece of Work" producer="Piece of Work">
      <Page size="A4" style={s.page}>
        {(header.name || header.headline || contact.length > 0) && (
          <View style={s.header}>
            {header.name ? <Text style={s.name}>{header.name}</Text> : null}
            {header.headline ? <Text style={s.headline}>{header.headline}</Text> : null}
            {contact.length > 0 ? <Text style={s.contact}>{contact.join("  |  ")}</Text> : null}
          </View>
        )}
        {printableSections(snapshot).map((section) => (
          <PdfSection key={section.id} section={section} />
        ))}
      </Page>
    </Document>
  )
}

function PdfSection({ section }: { section: ResumeSection }) {
  return (
    <View style={s.section}>
      {/* Keep a heading with the start of its content. */}
      <Text style={s.heading} minPresenceAhead={40}>
        {section.title || " "}
      </Text>
      {section.type === "skills" ? (
        <Text>{section.blocks.map((b) => b.text.trim()).join(", ")}</Text>
      ) : section.type === "summary" ? (
        section.blocks.map((b) => (
          <Text key={b.id} style={s.paragraph}>
            {b.text}
          </Text>
        ))
      ) : section.type === "custom" ? (
        section.blocks.map((b) => <Bullet key={b.id} text={b.text} />)
      ) : (
        section.entries.map((e) => <PdfEntry key={e.id} entry={e} />)
      )}
    </View>
  )
}

function PdfEntry({ entry }: { entry: ResumeEntry }) {
  const heading = entryHeading(entry)
  const subtitle = entrySubtitle(entry)
  return (
    <View style={s.entry}>
      <View wrap={false}>
        <View style={s.entryTop}>
          <Text style={s.entryTitle}>{heading}</Text>
          {entry.dates ? <Text style={s.dates}>{entry.dates}</Text> : null}
        </View>
        {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
      </View>
      {entry.description.trim() ? <Text style={s.paragraph}>{entry.description}</Text> : null}
      {entry.blocks.map((b) => (
        <Bullet key={b.id} text={b.text} />
      ))}
      {entry.tools.trim() ? <Text style={s.small}>Tools: {entry.tools}</Text> : null}
      {entry.link.trim() ? (
        <Text style={s.small}>
          {safeHref(entry.link) ? (
            <Link src={safeHref(entry.link)!} style={s.link}>
              {displayUrl(entry.link)}
            </Link>
          ) : (
            entry.link
          )}
        </Text>
      ) : null}
    </View>
  )
}

function Bullet({ text }: { text: string }) {
  return (
    <View style={s.bullet} wrap={false}>
      <Text style={s.bulletMark}>•</Text>
      <Text style={s.bulletText}>{text}</Text>
    </View>
  )
}
