"use client"

import { useEffect } from "react"
import Link from "next/link"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { Controller, useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { ArrowLeftIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"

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
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { EMPLOYMENT_TYPES } from "@/features/jobs/lib/stages"

import { useDeleteEntry, useLibraryEntries, useSaveEntry } from "../api/library"
import { ADDITIONAL_CATEGORIES, CATEGORY, isLibraryCategory, itemKindsPhrase, tabFor } from "../lib/categories"
import { emptyEntryForm, entryFormSchema, entryToForm, formToEntry, type EntryFormValues } from "../lib/schema"
import type { LibraryCategory, LibraryEntry } from "../lib/types"

import { ItemsEditor } from "./items-editor"
import { MonthField } from "./month-field"
import { SkillLinker } from "./skill-linker"

/** /library/[entryId] and /library/new?category=… (TAD 7.1). */
export function EntryEditorPage() {
  const { entryId } = useParams<{ entryId: string }>()
  const searchParams = useSearchParams()
  const isNew = entryId === "new"
  const categoryParam = searchParams.get("category")
  const newCategory: LibraryCategory = isLibraryCategory(categoryParam) ? categoryParam : "experience"

  const { data: entries, isPending, isError, refetch } = useLibraryEntries()
  const entry = isNew ? undefined : entries?.find((e) => e.id === entryId)
  const category = entry?.category ?? newCategory
  const backHref = `/library${tabFor(category) === "experience" ? "" : `?tab=${tabFor(category)}`}`

  let body: React.ReactNode
  if (isNew) body = <EntryForm key={`new-${newCategory}`} category={newCategory} />
  else if (isPending) body = <EditorSkeleton />
  else if (isError)
    body = (
      <div role="alert" className="flex flex-col items-start gap-3 border-2 border-pow-black bg-pow-white p-6">
        <p className="font-bold">Couldn&apos;t load this entry. Check your connection.</p>
        <Button variant="outline" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    )
  else if (!entry)
    body = (
      <div className="border-2 border-pow-black bg-pow-white p-6">
        <h1 className="text-2xl font-extrabold">Entry not found</h1>
        <p className="mt-2 font-medium">It may have been deleted.</p>
      </div>
    )
  else body = <EntryForm key={entry.id} category={entry.category} entry={entry} />

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <Link
        href={backHref}
        className="flex items-center gap-2 self-start text-sm font-bold underline decoration-2 underline-offset-4"
      >
        <ArrowLeftIcon aria-hidden className="size-4" />
        Back to the library
      </Link>
      {body}
    </div>
  )
}

function EntryForm({ category: initialCategory, entry }: { category: LibraryCategory; entry?: LibraryEntry }) {
  const router = useRouter()
  const save = useSaveEntry()
  const form = useForm<EntryFormValues>({
    resolver: zodResolver(entryFormSchema),
    defaultValues: entry ? entryToForm(entry) : emptyEntryForm(initialCategory),
  })
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = form
  const category = useWatch({ control, name: "category" })
  const isCurrent = useWatch({ control, name: "is_current" })
  const c = CATEGORY[category]
  const isAdditional = tabFor(category) === "additional"

  // Keep the form in step with the saved entry after a save.
  useEffect(() => {
    if (entry && !isDirty) reset(entryToForm(entry))
  }, [entry, isDirty, reset])

  async function onSubmit(values: EntryFormValues) {
    try {
      const saved = await save.mutateAsync({ id: entry?.id, entry: formToEntry(values) })
      reset(entryToForm(saved))
      if (entry) {
        toast.success("Saved.")
      } else {
        toast.success(
          c.itemKinds.length > 0
            ? `Added ${saved.title}. Now add its ${itemKindsPhrase(c.itemKinds)}.`
            : `Added ${saved.title}.`,
        )
        router.replace(`/library/${saved.id}`)
      }
    } catch (err) {
      console.error(err)
      toast.error("Couldn't save. Check your connection and try again.")
    }
  }

  const heading = entry ? entry.title : `Add ${c.noun}`

  return (
    <div className="flex flex-col gap-10">
      <header className="flex flex-col gap-2 border-b-3 border-pow-black pb-6">
        <p className="text-xs font-bold tracking-widest uppercase">
          <span className="mr-2 inline-block size-2.5 bg-pow-red align-middle" aria-hidden />
          {c.label}
        </p>
        <h1 className="font-display text-3xl leading-[0.95] tracking-tight uppercase md:text-4xl">{heading}</h1>
      </header>

      <form
        noValidate
        onSubmit={handleSubmit(onSubmit)}
        aria-label={entry ? `Edit ${entry.title}` : `New ${c.noun}`}
        className="flex flex-col gap-6"
      >
        <p className="text-sm font-medium text-pow-dark-grey">Fields marked * are required.</p>
        <div className="grid gap-5 sm:grid-cols-2">
          {isAdditional && !entry && (
            <Field id="category" label="Type" required className="sm:col-span-2">
              {(a) => (
                <NativeSelect {...a} {...register("category")} className="sm:w-72">
                  {ADDITIONAL_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY[cat].label}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
          )}

          <Field id="title" label={c.title} required error={errors.title?.message}>
            {(a) => <Input {...a} autoFocus={!entry} placeholder={c.titlePlaceholder} {...register("title")} />}
          </Field>
          {c.organization && (
            <Field id="organization" label={c.organization} error={errors.organization?.message}>
              {(a) => <Input {...a} {...register("organization")} />}
            </Field>
          )}
          {c.fieldOfStudy && (
            <Field id="field_of_study" label="Field of study" error={errors.field_of_study?.message}>
              {(a) => <Input {...a} {...register("field_of_study")} />}
            </Field>
          )}
          {c.level && (
            <Field id="level" label="Proficiency" error={errors.level?.message}>
              {(a) => <Input {...a} placeholder="e.g. Native, Fluent, Conversational" {...register("level")} />}
            </Field>
          )}
          {c.employmentType && (
            <Field id="employment_type" label="Employment type" error={errors.employment_type?.message}>
              {(a) => (
                <NativeSelect {...a} {...register("employment_type")}>
                  <option value="">Not specified</option>
                  {EMPLOYMENT_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
          )}
          {c.location && (
            <Field id="location" label="Location" error={errors.location?.message}>
              {(a) => <Input {...a} placeholder="e.g. Vancouver or Remote" {...register("location")} />}
            </Field>
          )}

          {c.dates !== "none" && (
            <Controller
              control={control}
              name="start"
              render={({ field }) => (
                <MonthField
                  id="start"
                  label={c.startLabel ?? "Date"}
                  value={field.value}
                  onChange={field.onChange}
                  error={errors.start?.message}
                />
              )}
            />
          )}
          {c.dates === "range" && (
            <div className="flex flex-col gap-3">
              <Controller
                control={control}
                name="end"
                render={({ field }) => (
                  <MonthField
                    id="end"
                    label={c.endLabel ?? "End date"}
                    value={c.current && isCurrent ? "" : field.value}
                    onChange={field.onChange}
                    error={c.current && isCurrent ? undefined : errors.end?.message}
                    disabled={Boolean(c.current && isCurrent)}
                  />
                )}
              />
              {c.current && (
                <label className="flex items-center gap-2 text-sm font-bold">
                  <input type="checkbox" className="size-5 accent-pow-red" {...register("is_current")} />
                  {c.current}
                </label>
              )}
            </div>
          )}

          {c.credentialUrl && (
            <Field id="credential_url" label="Credential link" error={errors.credential_url?.message} className="sm:col-span-2">
              {(a) => <Input {...a} type="url" inputMode="url" placeholder="https://" {...register("credential_url")} />}
            </Field>
          )}
          {c.url && (
            <Field id="url" label={c.url} error={errors.url?.message} className="sm:col-span-2">
              {(a) => <Input {...a} type="url" inputMode="url" placeholder="https://" {...register("url")} />}
            </Field>
          )}
          {c.description && (
            <Field
              id="description"
              label={c.description}
              required={category === "summary"}
              error={errors.description?.message}
              className="sm:col-span-2"
            >
              {(a) => <Textarea {...a} rows={category === "summary" ? 6 : 4} {...register("description")} />}
            </Field>
          )}
          {c.tools && (
            <Field
              id="tools"
              label="Tools and technologies"
              hint="Separate with commas, e.g. Figma, Miro, Jira."
              error={errors.tools?.message}
              className="sm:col-span-2"
            >
              {(a) => <Input {...a} {...register("tools")} />}
            </Field>
          )}
        </div>

        <div className="flex flex-wrap gap-3">
          <Button type="submit" size="lg" disabled={isSubmitting} aria-busy={isSubmitting || undefined}>
            {isSubmitting ? "Saving…" : entry ? "Save changes" : `Save ${c.noun}`}
          </Button>
          {!entry && (
            <Button type="button" size="lg" variant="outline" onClick={() => router.back()}>
              Cancel
            </Button>
          )}
        </div>
      </form>

      {entry && (
        <>
          {c.itemKinds.map((kind) => (
            <ItemsEditor key={kind} entry={entry} kind={kind} />
          ))}
          {c.skills && <SkillLinker entry={entry} />}
          <DeleteEntry entry={entry} />
        </>
      )}
      {!entry && c.itemKinds.length > 0 && (
        <p className="border-2 border-dashed border-pow-light-grey bg-pow-white p-4 text-sm font-semibold text-pow-dark-grey">
          Save first, then add{" "}
          {itemKindsPhrase(c.itemKinds)}{" "}
          one at a time{c.skills ? " and link skills" : ""}.
        </p>
      )}
    </div>
  )
}

function DeleteEntry({ entry }: { entry: LibraryEntry }) {
  const router = useRouter()
  const deleteEntry = useDeleteEntry()
  const tab = tabFor(entry.category)
  return (
    <section aria-labelledby="danger-heading" className="flex flex-col items-start gap-3 border-t-2 border-pow-black pt-6">
      <h2 id="danger-heading" className="sr-only">
        Delete
      </h2>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="destructive">
            <Trash2Icon aria-hidden /> Delete from library
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this from your library?</AlertDialogTitle>
            <AlertDialogDescription className="font-medium text-pow-dark-grey">
              {entry.title} and everything in it will be removed from the Master Library. This can&apos;t be undone.
              Resumes you&apos;ve already made keep their own copy.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() =>
                // mutateAsync: the page re-renders without this entry once the
                // library refreshes, and mutate's callbacks don't run after unmount.
                deleteEntry.mutateAsync(entry.id).then(
                  () => {
                    toast.success(`Deleted ${entry.title}.`)
                    router.push(`/library${tab === "experience" ? "" : `?tab=${tab}`}`)
                  },
                  () => toast.error("Couldn't delete it. Try again."),
                )
              }
            >
              Delete from library
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}

function EditorSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <span className="sr-only">Loading entry</span>
      <Skeleton className="h-12 w-2/3" />
      <Skeleton className="h-64" />
    </div>
  )
}
