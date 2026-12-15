"use client"

import { A4Page, PreviewLink, pt } from "@/components/editor/a4-page"

import { printableSections } from "../lib/build"
import type { ResumeBlock, ResumeEntry, ResumeSection, ResumeSnapshot, SectionType } from "../lib/snapshot"
import { displayUrl, entryHeading, entrySubtitle, pointLink, safeHref, titleLink } from "../template/contact"
import { lookFor, skillLines, type Look } from "../template/designs"

import { PreviewHeader, PreviewHeading } from "./preview-parts"

/**
 * The HTML twin of the resume PDF (TAD 8), built from the same design
 * measurements, on an A4 sheet that scales to fit its column.
 */
export function ResumePreview({ snapshot, label = "Resume preview" }: { snapshot: ResumeSnapshot; label?: string }) {
  const sections = printableSections(snapshot)
  const { header } = snapshot
  const look = lookFor(snapshot.design, snapshot.size)

  return (
    <A4Page
      label={label}
      style={{ padding: pt(look.margin), fontSize: pt(look.font.body), lineHeight: look.lineHeight, color: look.color.text }}
    >
      <PreviewHeader header={header} look={look} rule={look.headerRule} after={look.headerRule ? look.space.beforeSection - 3 : look.space.afterHeader} />
      {sections.length === 0 && !header.name ? (
        <p className="font-sans text-sm font-semibold text-pow-muted">
          Add content on the left and it appears here as it will in the PDF.
        </p>
      ) : (
        sections.map((s, i) => <PreviewSection key={s.id} section={s} look={look} first={i === 0} />)
      )}
    </A4Page>
  )
}

function PreviewSection({ section, look, first }: { section: ResumeSection; look: Look; first: boolean }) {
  return (
    <section style={{ marginTop: first ? 0 : pt(look.space.beforeSection) }}>
      <PreviewHeading look={look}>{section.title}</PreviewHeading>
      {section.type === "skills" ? (
        skillLines(section.blocks).map((l, i) => (
          <p key={i} style={{ marginTop: i > 0 ? pt(look.space.betweenBullets) : 0 }}>
            {l.label && <strong style={{ fontWeight: 700, color: look.color.label }}>{l.label}: </strong>}
            {l.text}
          </p>
        ))
      ) : section.type === "summary" ? (
        section.blocks.map((b, i) => (
          <p key={b.id} style={{ marginTop: i > 0 ? pt(2) : 0, whiteSpace: "pre-line" }}>
            {b.text}
          </p>
        ))
      ) : section.type === "custom" ? (
        <Bullets blocks={section.blocks} look={look} />
      ) : (
        section.entries.map((e) => <PreviewEntry key={e.id} entry={e} type={section.type} look={look} />)
      )}
    </section>
  )
}

function PreviewEntry({ entry, type, look }: { entry: ResumeEntry; type: SectionType; look: Look }) {
  const c = look.color
  const heading = entryHeading(entry)
  const inline = titleLink(type, entry)
  const href = safeHref(entry.link)
  const org = entry.organization.trim()
  const location = entry.location.trim()
  const description = entry.description.trim()
  const subtitle = look.orgInline ? "" : entrySubtitle(entry)
  const small = { fontSize: pt(look.font.small), marginTop: pt(2) }
  const row = { display: "flex", justifyContent: "space-between", gap: pt(12) }
  return (
    <div style={{ marginBottom: pt(look.space.betweenEntries) }}>
      <div style={row}>
        <h3 style={{ fontWeight: 700 }}>
          {heading}
          {inline && (
            <>
              {heading && " – "}
              <PreviewLink href={inline.href}>{inline.label}</PreviewLink>
            </>
          )}
          {look.orgInline && org && (
            <>
              {(heading || inline) && <span style={{ fontWeight: 400, color: c.muted, whiteSpace: "pre" }}>{"  |  "}</span>}
              <span style={{ fontWeight: 400 }}>{org}</span>
            </>
          )}
        </h3>
        {entry.dates && <p style={{ fontSize: pt(look.font.small), fontWeight: 600, color: c.dates, flexShrink: 0 }}>{entry.dates}</p>}
      </div>
      {subtitle && <p style={{ fontSize: pt(look.font.small), fontStyle: "italic", color: c.muted }}>{subtitle}</p>}
      {look.orgInline && (description || location) && (
        <div style={row}>
          <p style={{ flex: 1, fontSize: pt(look.font.small), fontStyle: "italic", color: c.muted, whiteSpace: "pre-line" }}>{description}</p>
          {location && <p style={{ fontSize: pt(look.font.small), color: c.muted, flexShrink: 0 }}>{location}</p>}
        </div>
      )}
      {!look.orgInline && description && <p style={{ marginTop: pt(2), whiteSpace: "pre-line" }}>{entry.description}</p>}
      <Bullets blocks={entry.blocks} look={look} />
      {entry.tools.trim() && <p style={small}>Tools: {entry.tools}</p>}
      {entry.link.trim() && !inline && <p style={small}>{href ? <PreviewLink href={href}>{displayUrl(entry.link)}</PreviewLink> : entry.link}</p>}
    </div>
  )
}

function Bullets({ blocks, look }: { blocks: ResumeBlock[]; look: Look }) {
  if (blocks.length === 0) return null
  return (
    <ul>
      {blocks.map((b) => {
        const link = pointLink(b)
        return (
          <li key={b.id} style={{ display: "flex", marginTop: pt(look.space.betweenBullets) }}>
            <span aria-hidden style={{ width: pt(look.space.bulletIndent), flexShrink: 0, color: look.color.bullet }}>
              •
            </span>
            <span style={{ flex: 1, whiteSpace: "pre-line" }}>
              {b.text}
              {link && (
                <>
                  {" "}
                  <PreviewLink href={link.href}>{link.label}</PreviewLink>
                </>
              )}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
