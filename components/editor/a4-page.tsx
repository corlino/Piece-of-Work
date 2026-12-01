"use client"

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"

import { COLOR, FONT, PAGE } from "@/features/resumes/template/tokens"

/** CSS pixels per PDF point. */
const PX = 96 / 72
export const pt = (n: number) => `${n}pt`

/**
 * An A4 sheet for HTML previews of the PDFs (resume, cover letter). It
 * renders at true size and scales down to fit its column. Page breaks are
 * marked approximately; the real PDF shows the exact pages.
 */
export function A4Page({
  label,
  style,
  children,
}: {
  label: string
  /** Overrides for the page's padding, font size and line height. */
  style?: CSSProperties
  children: ReactNode
}) {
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
    ...style,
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
          {children}
        </article>
      </div>
    </div>
  )
}

/** A link in a preview, as in the PDF: underlined, in the colour of the text around it. */
export function PreviewLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" style={{ color: "inherit", textDecoration: "underline" }}>
      {children}
    </a>
  )
}
