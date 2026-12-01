"use client"

import { Fragment } from "react"

import { A4Page, PreviewLink, pt } from "@/components/editor/a4-page"

import { printableSections } from "../lib/build"
import type { ResumeEntry, ResumeSection, ResumeSnapshot, SectionType } from "../lib/snapshot"
import { contactParts, displayUrl, entryHeading, entrySubtitle, safeHref, titleLink } from "../template/contact"
import { COLOR, FONT, SPACE } from "../template/tokens"

/**
 * The HTML twin of the classic-v1 PDF (TAD 8), built from the same tokens,
 * on an A4 sheet that scales to fit its column.
 */
export function ResumePreview({ snapshot, label = "Resume preview" }: { snapshot: ResumeSnapshot; label?: string }) {
  const sections = printableSections(snapshot)
  const { header } = snapshot
  const contact = contactParts(header)

  return (
    <A4Page label={label}>
      {(header.name || header.headline || contact.length > 0) && (
        <header style={{ marginBottom: pt(SPACE.afterHeader) }}>
          {header.name && (
            <p style={{ fontSize: pt(FONT.name), fontWeight: 700, lineHeight: 1.1 }}>{header.name}</p>
          )}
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
        </header>
      )}

      {sections.length === 0 && !header.name ? (
        <p className="font-sans text-sm font-semibold text-pow-muted">
          Add content on the left and it appears here as it will in the PDF.
        </p>
      ) : (
        sections.map((s) => <PreviewSection key={s.id} section={s} />)
      )}
    </A4Page>
  )
}

function PreviewSection({ section }: { section: ResumeSection }) {
  return (
    <section style={{ marginTop: pt(SPACE.beforeSection) }}>
      <h2
        style={{
          fontSize: pt(FONT.heading),
          fontWeight: 700,
          textTransform: "uppercase",
          letterSpacing: pt(0.6),
          borderBottom: `${pt(SPACE.ruleWidth)} solid ${COLOR.rule}`,
          paddingBottom: pt(2),
          marginBottom: pt(SPACE.afterHeading),
        }}
      >
        {section.title}
      </h2>
      {section.type === "skills" ? (
        <p>{section.blocks.map((b) => b.text.trim()).join(", ")}</p>
      ) : section.type === "summary" ? (
        section.blocks.map((b) => (
          <p key={b.id} style={{ marginTop: pt(2), whiteSpace: "pre-line" }}>
            {b.text}
          </p>
        ))
      ) : section.type === "custom" ? (
        <Bullets blocks={section.blocks} />
      ) : (
        section.entries.map((e) => <PreviewEntry key={e.id} entry={e} type={section.type} />)
      )}
    </section>
  )
}


function PreviewEntry({ entry, type }: { entry: ResumeEntry; type: SectionType }) {
  const subtitle = entrySubtitle(entry)
  const heading = entryHeading(entry)
  const inline = titleLink(type, entry)
  const href = safeHref(entry.link)
  return (
    <div style={{ marginBottom: pt(SPACE.betweenEntries) }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: pt(12) }}>
        <h3 style={{ fontSize: pt(FONT.title), fontWeight: 600 }}>
          {heading}
          {inline && (
            <>
              {heading && " – "}
              <PreviewLink href={inline.href}>{inline.label}</PreviewLink>
            </>
          )}
        </h3>
        {entry.dates && <p style={{ fontSize: pt(FONT.small), flexShrink: 0 }}>{entry.dates}</p>}
      </div>
      {subtitle && <p style={{ fontSize: pt(FONT.small), fontStyle: "italic", color: COLOR.muted }}>{subtitle}</p>}
      {entry.description.trim() && <p style={{ marginTop: pt(2), whiteSpace: "pre-line" }}>{entry.description}</p>}
      <Bullets blocks={entry.blocks} />
      {entry.tools.trim() && <p style={{ fontSize: pt(FONT.small), marginTop: pt(2) }}>Tools: {entry.tools}</p>}
      {entry.link.trim() && !inline && (
        <p style={{ fontSize: pt(FONT.small), marginTop: pt(2) }}>
          {href ? <PreviewLink href={href}>{displayUrl(entry.link)}</PreviewLink> : entry.link}
        </p>
      )}
    </div>
  )
}

function Bullets({ blocks }: { blocks: { id: string; text: string }[] }) {
  if (blocks.length === 0) return null
  return (
    <ul>
      {blocks.map((b) => (
        <li key={b.id} style={{ display: "flex", marginTop: pt(SPACE.betweenBullets) }}>
          <span aria-hidden style={{ width: pt(SPACE.bulletIndent), flexShrink: 0 }}>
            •
          </span>
          <span style={{ flex: 1, whiteSpace: "pre-line" }}>{b.text}</span>
        </li>
      ))}
    </ul>
  )
}
