import type { Metadata } from "next"

import { LogOutIcon } from "lucide-react"

import { signOut } from "@/lib/auth/actions"
import { PageHeader } from "@/components/shell/page-header"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { AIUsageSettings, SynonymSettings } from "@/features/ai/components/ai-settings"
import { ProfileForm } from "@/features/settings/components/profile-form"

export const metadata: Metadata = { title: "Settings" }

const sections = [{ title: "Your data", body: "Export everything as JSON, or delete it all.", milestone: "M6" }]

export default function SettingsPage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="Account"
        title="Settings"
        actions={
          <form action={signOut}>
            <Button type="submit" variant="outline">
              <LogOutIcon aria-hidden /> Sign out
            </Button>
          </form>
        }
      />
      <Card className="max-w-3xl">
        <CardHeader>
          <CardTitle>
            <h2>Profile</h2>
          </CardTitle>
          <CardDescription>Name and contact details for your resume header.</CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm />
        </CardContent>
      </Card>
      <div className="grid max-w-5xl items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>AI usage</h2>
            </CardTitle>
            <CardDescription>Today&apos;s free-tier use and the daily Gemini limit.</CardDescription>
          </CardHeader>
          <CardContent>
            <AIUsageSettings />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Keyword synonyms</h2>
            </CardTitle>
            <CardDescription>Terms that count as the same keyword when matching, such as UX and user experience.</CardDescription>
          </CardHeader>
          <CardContent>
            <SynonymSettings />
          </CardContent>
        </Card>
      </div>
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
