"use client"

import { Fragment, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"

import { printableSections } from "../lib/build"
import type { ResumeEntry, ResumeSection, ResumeSnapshot, SectionType } from "../lib/snapshot"
import { contactParts, displayUrl, entryHeading, entrySubtitle, safeHref, titleLink } from "../template/contact"
import { COLOR, FONT, PAGE, SPACE } from "../template/tokens"

/** CSS pixels per PDF point. */
const PX = 96 / 72
const pt = (n: number) => `${n}pt`

/**
 * The HTML twin of the classic-v1 PDF (TAD 8), built from the same tokens.
 * It renders at true A4 size and scales down to fit its column. Page breaks
 * are marked approximately; "View exact PDF" shows the real pagination.
 */
export function ResumePreview({ snapshot, label = "Resume preview" }: { snapshot: ResumeSnapshot; label?: string }) {
  const outer = useRef<HTMLDivElement>(null)
  const page = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const [height, setHeight] = useState(PAGE.height * PX)

  useLayoutEffect(() => {
    const o = outer.current
    const p = page.current
    if (!o || !p) return
    const measure = () => {
      setScale(Math.min(1, o.clientWidth / (PAGE.width * PX)))
      setHeight(Math.max(PAGE.height * PX, p.scrollHeight))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(o)
    observer.observe(p)
    return () => observer.disconnect()
  }, [])

  const pages = Math.max(1, Math.ceil(height / (PAGE.height * PX) - 0.02))
  const sections = printableSections(snapshot)
  const { header } = snapshot
  const contact = contactParts(header)

  const pageStyle: CSSProperties = {
    width: pt(PAGE.width),
    minHeight: pt(PAGE.height),
    padding: pt(PAGE.margin),
    transform: `scale(${scale})`,
    transformOrigin: "top left",
    fontFamily: `"${FONT.family}", "Source Sans Pro", Arial, sans-serif`,
    fontSize: pt(FONT.body),
    lineHeight: FONT.lineHeight,
    color: COLOR.text,
    fontVariantLigatures: "none",
  }

  return (
    <div ref={outer} className="w-full">
      <div style={{ height: height * scale }} className="relative">
        <article
          ref={page}
          aria-label={label}
          style={pageStyle}
          className="absolute top-0 left-0 bg-pow-white shadow-[0_0_0_1px_var(--color-pow-light-grey)]"
        >
          {Array.from({ length: pages - 1 }, (_, i) => (
            <div
              key={i}
              aria-hidden
              className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-pow-light-grey"
              style={{ top: pt(PAGE.height * (i + 1)) }}
            >
              <span className="absolute top-1 right-2 font-sans text-[9pt] font-bold text-pow-muted">Page {i + 2}</span>
            </div>
          ))}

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
                      {p.href ? <ResumeLink href={p.href}>{p.text}</ResumeLink> : p.text}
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
        </article>
      </div>
    </div>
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

/** A link in the preview, as in the PDF: underlined, in the colour of the text around it. */
function ResumeLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" style={{ color: "inherit", textDecoration: "underline" }}>
      {children}
    </a>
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
              <ResumeLink href={inline.href}>{inline.label}</ResumeLink>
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
          {href ? <ResumeLink href={href}>{displayUrl(entry.link)}</ResumeLink> : entry.link}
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
