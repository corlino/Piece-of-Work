import type { Metadata } from "next"

import { PageHeader } from "@/components/shell/page-header"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export const metadata: Metadata = { title: "Settings" }

const sections = [
  { title: "Profile", body: "Name and contact details for your resume header.", milestone: "M4" },
  { title: "AI usage", body: "Daily Gemini and Groq usage, and the daily limit.", milestone: "M5" },
  { title: "Keyword synonyms", body: "Terms that count as the same keyword, such as UX and user experience.", milestone: "M5" },
  { title: "Your data", body: "Export everything as JSON, or delete it all.", milestone: "M6" },
]

export default function SettingsPage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader eyebrow="Account" title="Settings" />
      <div className="grid gap-4 md:grid-cols-2">
        {sections.map((s) => (
          <Card key={s.title}>
            <CardHeader>
              <CardTitle>{s.title}</CardTitle>
              <CardDescription>{s.body}</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-xs font-bold tracking-wide uppercase">Arrives in {s.milestone}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
