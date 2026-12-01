"use client"

import { useState } from "react"
import { XIcon } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

import { useLinkSkill, useSkills, useUnlinkSkill } from "../api/library"
import type { LibraryEntry } from "../lib/types"

/**
 * Link skills to an entry (PRD 4.3). Type a name: an existing skill is
 * linked, a new one is added to the central skills list first.
 */
export function SkillLinker({ entry }: { entry: LibraryEntry }) {
  const { data: skills = [] } = useSkills()
  const link = useLinkSkill(entry.id)
  const unlink = useUnlinkSkill(entry.id)
  const [name, setName] = useState("")
  const [status, setStatus] = useState("")

  const linkedIds = new Set(entry.skill_links.map((l) => l.skill_id))
  const linked = skills.filter((s) => linkedIds.has(s.id))
  const suggestions = skills.filter((s) => !linkedIds.has(s.id))

  async function submit() {
    const value = name.trim()
    if (!value) return
    const exists = skills.some((s) => s.name.toLowerCase() === value.toLowerCase())
    try {
      await link.mutateAsync({ name: value, skills })
      setName("")
      setStatus(exists ? `Linked ${value}.` : `Added ${value} to your skills and linked it.`)
    } catch {
      toast.error("Couldn't link the skill. Try again.")
    }
  }

  return (
    <section aria-labelledby="skills-heading" className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-3 border-b-2 border-pow-black pb-2">
        <h2 id="skills-heading" className="text-xl font-extrabold">
          Skills used
        </h2>
        <span className="text-sm font-bold text-pow-dark-grey">{linked.length}</span>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {status}
      </p>

      {linked.length > 0 ? (
        <ul className="flex flex-wrap gap-2" aria-label="Linked skills">
          {linked.map((skill) => (
            <li
              key={skill.id}
              className="flex items-center gap-1 border-2 border-pow-black bg-pow-white py-0.5 pr-0.5 pl-3 text-sm font-bold"
            >
              {skill.name}
              <Button
                variant="ghost"
                size="icon-sm"
                className="size-10 md:size-7"
                aria-label={`Unlink ${skill.name}`}
                disabled={unlink.isPending}
                onClick={() =>
                  unlink.mutate(skill.id, {
                    onSuccess: () => setStatus(`Unlinked ${skill.name}.`),
                    onError: () => toast.error("Couldn't unlink the skill."),
                  })
                }
              >
                <XIcon aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm font-medium text-pow-muted">No skills linked yet.</p>
      )}

      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <Label htmlFor="link-skill">Link a skill</Label>
        <div className="flex gap-2">
          <Input
            id="link-skill"
            list="skill-suggestions"
            autoComplete="off"
            value={name}
            maxLength={100}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Accessibility"
            aria-describedby="link-skill-hint"
            className="flex-1"
          />
          <datalist id="skill-suggestions">
            {suggestions.map((s) => (
              <option key={s.id} value={s.name} />
            ))}
          </datalist>
          <Button type="submit" variant="outline" disabled={!name.trim() || link.isPending}>
            Link
          </Button>
        </div>
        <p id="link-skill-hint" className="text-sm font-medium text-pow-muted">
          Pick one of your skills or type a new one; new skills are added to your Skills list.
        </p>
      </form>
    </section>
  )
}
