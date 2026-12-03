"use client"

import { Fragment, type ReactNode } from "react"

import { PreviewLink, pt } from "@/components/editor/a4-page"

import type { ResumeHeader } from "../lib/snapshot"
import { contactParts } from "../template/contact"
import type { Look } from "../template/designs"

/** The HTML twin of PdfHeader. */
export function PreviewHeader({ header, look, rule, after }: { header: ResumeHeader; look: Look; rule: boolean; after: number }) {
  const contact = contactParts(header)
  if (!header.name && !header.headline && contact.length === 0) return null
  const c = look.color
  return (
    <header style={{ marginBottom: pt(after), textAlign: look.align }}>
      {header.name && (
        <p
          style={{
            fontSize: pt(look.font.name),
            fontWeight: look.nameWeight,
            lineHeight: 1.1,
            color: c.name,
            letterSpacing: pt(look.nameTracking),
            textTransform: look.nameUpper ? "uppercase" : "none",
          }}
        >
          {header.name}
        </p>
      )}
      {header.headline && (
        <p
          style={{
            fontSize: pt(look.font.headline),
            fontWeight: look.headlineWeight,
            color: c.headline,
            textTransform: look.headlineUpper ? "uppercase" : "none",
            letterSpacing: look.headlineUpper ? pt(look.space.headingTracking) : undefined,
            marginTop: pt(3),
          }}
        >
          {header.headline}
        </p>
      )}
      {contact.length > 0 && (
        <p style={{ fontSize: pt(look.font.contact), color: c.muted, marginTop: pt(4), whiteSpace: "pre-wrap" }}>
          {contact.map((p, i) => (
            <Fragment key={i}>
              {i > 0 && `  ${look.separator}  `}
              {p.href ? <PreviewLink href={p.href}>{p.text}</PreviewLink> : p.text}
            </Fragment>
          ))}
        </p>
      )}
      {rule && <div aria-hidden style={{ borderBottom: `${pt(look.space.rule)} solid ${c.rule}`, marginTop: pt(look.space.headerRule) }} />}
    </header>
  )
}

/** The HTML twin of PdfHeading. */
export function PreviewHeading({ look, children }: { look: Look; children: ReactNode }) {
  const c = look.color
  const text = {
    fontSize: pt(look.font.heading),
    fontWeight: 700,
    color: c.heading,
    textTransform: "uppercase" as const,
    letterSpacing: pt(look.space.headingTracking),
  }
  if (look.headingStyle === "rule-after")
    return (
      <h2 style={{ ...text, display: "flex", alignItems: "center", gap: pt(8), marginBottom: pt(look.space.afterHeading) }}>
        <span>{children}</span>
        <span aria-hidden style={{ flex: 1, borderBottom: `${pt(look.space.rule)} solid ${c.rule}` }} />
      </h2>
    )
  const style =
    look.headingStyle === "bar"
      ? { borderLeft: `${pt(look.space.bar)} solid ${c.bullet}`, paddingLeft: pt(6) }
      : { borderBottom: `${pt(look.space.rule)} solid ${c.rule}`, paddingBottom: pt(2) }
  return <h2 style={{ ...text, ...style, marginBottom: pt(look.space.afterHeading) }}>{children}</h2>
}
