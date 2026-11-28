"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"
import { z } from "zod"

import { EmptyState } from "@/components/shell/empty-state"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"

import { useDeleteSkill, useSaveSkill } from "../api/library"
import { PROFICIENCY, proficiencyLabel } from "../lib/categories"
import type { LibraryEntry, SkillWithLinks } from "../lib/types"

const skillSchema = z.object({
  name: z.string().trim().min(1, "Enter the skill's name.").max(100, "Keep the name under 100 characters."),
  description: z
    .string()
    .trim()
    .max(1_000, "Keep the description under 1,000 characters.")
    .transform((v) => v || null),
  proficiency: z
    .enum(["", "1", "2", "3", "4", "5"])
    .transform((v) => (v ? Number(v) : null)),
})

/** The central skills list (PRD 4.2 B). */
export function SkillsPanel({
  skills,
  allSkills,
  entries,
  query,
}: {
  /** Skills matching the search. */
  skills: SkillWithLinks[]
  allSkills: SkillWithLinks[]
  entries: LibraryEntry[]
  query: string
}) {
  const [dialog, setDialog] = useState<{ open: boolean; skill?: SkillWithLinks }>({ open: false })
  const entriesById = new Map(entries.map((e) => [e.id, e]))

  const addButton = (
    <Button onClick={() => setDialog({ open: true })}>
      <PlusIcon aria-hidden /> Add skill
    </Button>
  )

  return (
    <>
      {allSkills.length === 0 ? (
        <EmptyState glyph="SK" title="No skills yet">
          <p>
            Keep one list of your skills, with how strong each one is, and link them to the roles where you used
            them. Skills you link from an experience entry appear here too.
          </p>
          <div className="mt-5">{addButton}</div>
        </EmptyState>
      ) : (
        <>
          <div>{addButton}</div>
          {skills.length === 0 ? (
            <p className="border-2 border-dashed border-pow-light-grey bg-pow-white p-6 text-center text-sm font-semibold text-pow-muted">
              No skills match &ldquo;{query}&rdquo;.
            </p>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {skills.map((skill) => {
                const linked = skill.skill_links
                  .map((l) => (l.entry_id ? entriesById.get(l.entry_id) : undefined))
                  .filter((e): e is LibraryEntry => Boolean(e))
                const level = proficiencyLabel(skill.proficiency)
                return (
                  <li key={skill.id} className="flex">
                    <article className="flex w-full flex-col gap-3 border-2 border-pow-black bg-pow-white p-5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-col gap-1">
                          <h3 className="text-lg leading-snug font-extrabold">{skill.name}</h3>
                          {level && (
                            <p className="flex items-center gap-2 text-xs font-bold">
                              <ProficiencyMeter value={skill.proficiency!} />
                              {level}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit ${skill.name}`}
                            onClick={() => setDialog({ open: true, skill })}
                          >
                            <PencilIcon aria-hidden />
                          </Button>
                          <DeleteSkill skill={skill} />
                        </div>
                      </div>
                      {skill.description && <p className="text-sm font-medium">{skill.description}</p>}
                      {linked.length > 0 ? (
                        <div className="flex flex-col gap-1">
                          <p className="text-xs font-extrabold tracking-widest uppercase">Used in</p>
                          <ul className="flex flex-col gap-1">
                            {linked.map((e) => (
                              <li key={e.id} className="text-sm font-semibold">
                                <Link
                                  href={`/library/${e.id}`}
                                  className="underline decoration-2 underline-offset-4 hover:decoration-pow-red"
                                >
                                  {e.title}
                                  {e.organization ? ` · ${e.organization}` : ""}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : (
                        <p className="text-sm font-medium text-pow-muted">Not linked to any entry yet.</p>
                      )}
                    </article>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}

      <SkillDialog
        open={dialog.open}
        skill={dialog.skill}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
      />
    </>
  )
}

/** Five squares, filled to the level. Decorative: the label carries the meaning. */
function ProficiencyMeter({ value }: { value: number }) {
  return (
    <span aria-hidden className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={`size-2.5 border-2 border-pow-black ${n <= value ? "bg-pow-black" : "bg-pow-white"}`} />
      ))}
    </span>
  )
}

function SkillDialog({
  open,
  skill,
  onOpenChange,
}: {
  open: boolean
  skill?: SkillWithLinks
  onOpenChange: (open: boolean) => void
}) {
  const save = useSaveSkill()
  const form = useForm<z.input<typeof skillSchema>, unknown, z.output<typeof skillSchema>>({
    resolver: zodResolver(skillSchema),
    defaultValues: { name: "", description: "", proficiency: "" },
  })
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = form

  useEffect(() => {
    if (open)
      reset({
        name: skill?.name ?? "",
        description: skill?.description ?? "",
        proficiency: skill?.proficiency ? (String(skill.proficiency) as "1") : "",
      })
  }, [open, skill, reset])

  async function onSubmit(values: z.output<typeof skillSchema>) {
    try {
      await save.mutateAsync({ id: skill?.id, skill: values })
      toast.success(skill ? "Skill updated." : `Added ${values.name}.`)
      onOpenChange(false)
    } catch (err) {
      const message = err instanceof Error ? err.message : ""
      if (message.startsWith("You already have")) setError("name", { message })
      else toast.error("Couldn't save the skill. Try again.")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-3xl font-normal uppercase">
            {skill ? "Edit skill" : "Add a skill"}
          </DialogTitle>
          <DialogDescription className="font-medium text-pow-dark-grey">
            Link skills to roles from each experience entry.
          </DialogDescription>
        </DialogHeader>
        <form id="skill-form" noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
          <Field id="skill-name" label="Skill" required error={errors.name?.message}>
            {(a) => <Input {...a} autoFocus placeholder="e.g. User research" {...register("name")} />}
          </Field>
          <Field id="skill-proficiency" label="Proficiency" error={errors.proficiency?.message}>
            {(a) => (
              <NativeSelect {...a} {...register("proficiency")}>
                <option value="">Not set</option>
                {PROFICIENCY.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.value} · {p.label}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
          <Field id="skill-description" label="Description" error={errors.description?.message}>
            {(a) => <Textarea {...a} rows={3} {...register("description")} />}
          </Field>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="skill-form" disabled={isSubmitting}>
            {isSubmitting ? "Saving…" : skill ? "Save changes" : "Add skill"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function DeleteSkill({ skill }: { skill: SkillWithLinks }) {
  const remove = useDeleteSkill()
  const links = skill.skill_links.length
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Delete ${skill.name}`}>
          <Trash2Icon aria-hidden />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {skill.name}?</AlertDialogTitle>
          <AlertDialogDescription className="font-medium text-pow-dark-grey">
            It will be removed from your skills
            {links > 0 ? ` and unlinked from ${links} ${links === 1 ? "entry" : "entries"}` : ""}. This can&apos;t be
            undone. Resumes you&apos;ve already made keep their own copy.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() =>
              // mutateAsync, not mutate: this card unmounts once the list refreshes,
              // and mutate's callbacks don't run after unmount.
              remove.mutateAsync(skill.id).then(
                () => toast.success(`Deleted ${skill.name}.`),
                () => toast.error("Couldn't delete the skill. Try again."),
              )
            }
          >
            Delete skill
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
