import { Document, Font, Link, Page, Text, View } from "@react-pdf/renderer"

import { printableSections } from "../lib/build"
import type { ResumeBlock, ResumeEntry, ResumeSection, ResumeSnapshot, SectionType } from "../lib/snapshot"

import { displayUrl, entryHeading, entrySubtitle, pointLink, safeHref, titleLink } from "./contact"
import { lookFor, skillLines, type Look } from "./designs"
import { PdfHeader, PdfHeading, pdfStyles } from "./pdf-parts"
import { FONT, FONT_FILES } from "./tokens"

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

export function ResumeDocument({ snapshot, title }: { snapshot: ResumeSnapshot; title: string }) {
  const look = lookFor(snapshot.design, snapshot.size)
  return (
    <Document title={title} author={snapshot.header.name || undefined} creator="Piece of Work" producer="Piece of Work">
      <Page size="A4" style={pdfStyles(look).page}>
        <PdfHeader header={snapshot.header} look={look} rule={look.headerRule} after={look.headerRule ? look.space.beforeSection - 3 : look.space.afterHeader} />
        {printableSections(snapshot).map((section, i) => (
          <PdfSection key={section.id} section={section} look={look} first={i === 0} />
        ))}
      </Page>
    </Document>
  )
}

function PdfSection({ section, look, first }: { section: ResumeSection; look: Look; first: boolean }) {
  return (
    <View style={{ marginTop: first ? 0 : look.space.beforeSection }}>
      <PdfHeading look={look}>{section.title || " "}</PdfHeading>
      {section.type === "skills" ? (
        skillLines(section.blocks).map((l, i) => (
          <Text key={i} style={{ marginTop: i > 0 ? look.space.betweenBullets : 0 }}>
            {l.label ? <Text style={{ fontWeight: 700, color: look.color.label }}>{l.label}: </Text> : null}
            {l.text}
          </Text>
        ))
      ) : section.type === "summary" ? (
        section.blocks.map((b, i) => (
          <Text key={b.id} style={{ marginTop: i > 0 ? 2 : 0 }}>
            {b.text}
          </Text>
        ))
      ) : section.type === "custom" ? (
        section.blocks.map((b) => <Bullet key={b.id} block={b} look={look} />)
      ) : (
        section.entries.map((e) => <PdfEntry key={e.id} entry={e} type={section.type} look={look} />)
      )}
    </View>
  )
}

function PdfEntry({ entry, type, look }: { entry: ResumeEntry; type: SectionType; look: Look }) {
  const c = look.color
  const heading = entryHeading(entry)
  const inline = titleLink(type, entry)
  const org = entry.organization.trim()
  const location = entry.location.trim()
  const description = entry.description.trim()
  const subtitle = look.orgInline ? "" : entrySubtitle(entry)
  const link = { color: c.text, textDecoration: "underline" as const }
  const small = { fontSize: look.font.small, marginTop: 2 }
  return (
    <View style={{ marginBottom: look.space.betweenEntries }}>
      <View wrap={false}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
          <Text style={{ fontWeight: 700, flexShrink: 1 }}>
            {heading}
            {inline ? (
              <>
                {heading ? " – " : null}
                <Link src={inline.href} style={link}>
                  {inline.label}
                </Link>
              </>
            ) : null}
            {look.orgInline && org ? (
              <>
                {heading || inline ? <Text style={{ fontWeight: 400, color: c.muted }}>{"  |  "}</Text> : null}
                <Text style={{ fontWeight: 400 }}>{org}</Text>
              </>
            ) : null}
          </Text>
          {entry.dates ? <Text style={{ fontSize: look.font.small, fontWeight: 600, color: c.dates, flexShrink: 0 }}>{entry.dates}</Text> : null}
        </View>
        {subtitle ? <Text style={{ fontSize: look.font.small, fontStyle: "italic", color: c.muted }}>{subtitle}</Text> : null}
        {/* Inline designs: the description (often a line about the organisation) in italics, the location on the right. */}
        {look.orgInline && (description || location) ? (
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
            <Text style={{ flex: 1, fontSize: look.font.small, fontStyle: "italic", color: c.muted }}>{description}</Text>
            {location ? <Text style={{ fontSize: look.font.small, color: c.muted, flexShrink: 0 }}>{location}</Text> : null}
          </View>
        ) : null}
      </View>
      {!look.orgInline && description ? <Text style={{ marginTop: 2 }}>{entry.description}</Text> : null}
      {entry.blocks.map((b) => (
        <Bullet key={b.id} block={b} look={look} />
      ))}
      {entry.tools.trim() ? <Text style={small}>Tools: {entry.tools}</Text> : null}
      {entry.link.trim() && !inline ? (
        <Text style={small}>
          {safeHref(entry.link) ? (
            <Link src={safeHref(entry.link)!} style={link}>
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

function Bullet({ block, look }: { block: ResumeBlock; look: Look }) {
  const link = pointLink(block)
  return (
    <View style={{ flexDirection: "row", marginTop: look.space.betweenBullets }} wrap={false}>
      <Text style={{ width: look.space.bulletIndent, color: look.color.bullet }}>•</Text>
      <Text style={{ flex: 1 }}>
        {block.text}
        {link ? (
          <>
            {" "}
            <Link src={link.href} style={{ color: look.color.text, textDecoration: "underline" }}>
              {link.label}
            </Link>
          </>
        ) : null}
      </Text>
    </View>
  )
}
