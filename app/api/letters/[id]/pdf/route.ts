import path from "node:path"

import { renderToBuffer } from "@react-pdf/renderer"
import type { NextRequest } from "next/server"
import { createElement } from "react"
import { z } from "zod"

import { letterFileName } from "@/features/letters/lib/build"
import { readLetter } from "@/features/letters/lib/snapshot"
import { LetterDocument } from "@/features/letters/template/letter-pdf"
import { registerResumeFonts } from "@/features/resumes/template/resume-pdf"
import { FONT_DIR } from "@/features/resumes/template/tokens"
import { createClient } from "@/lib/supabase/server"

const query = z.object({
  version: z.coerce.number().int().positive().optional(),
  download: z.enum(["1"]).optional(),
})

/**
 * GET /api/letters/[id]/pdf. Renders a cover letter's draft, or a saved
 * version with ?version=N, as an A4 PDF with real text. Add ?download=1 to
 * save it instead of opening it.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/letters/[id]/pdf">) {
  const { id } = await ctx.params
  const parsedId = z.uuid().safeParse(id)
  const parsed = query.safeParse(Object.fromEntries(request.nextUrl.searchParams))
  if (!parsedId.success || !parsed.success) return Response.json({ error: "Not found" }, { status: 404 })

  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  if (!claims?.claims?.sub) return Response.json({ error: "Sign in first" }, { status: 401 })

  // RLS limits both reads to the owner's rows.
  const { data: letter } = await supabase.from("cover_letters").select("title, draft").eq("id", parsedId.data).maybeSingle()
  if (!letter) return Response.json({ error: "Not found" }, { status: 404 })

  let content: unknown = letter.draft
  const versionNo = parsed.data.version
  if (versionNo) {
    const { data: version } = await supabase
      .from("cover_letter_versions")
      .select("content")
      .eq("letter_id", parsedId.data)
      .eq("version_no", versionNo)
      .maybeSingle()
    if (!version) return Response.json({ error: "Not found" }, { status: 404 })
    content = version.content
  }

  const snapshot = readLetter(content)
  if (!snapshot) return Response.json({ error: "This letter can't be read" }, { status: 422 })

  registerResumeFonts(path.join(process.cwd(), "public", FONT_DIR))
  // LetterDocument renders a <Document>, which is what renderToBuffer expects.
  const element = createElement(LetterDocument, { letter: snapshot, title: letter.title }) as unknown as Parameters<typeof renderToBuffer>[0]
  const pdf = await renderToBuffer(element)

  const fileName = letterFileName(letter.title, versionNo)
  const disposition = parsed.data.download ? "attachment" : "inline"
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="${fileName.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
