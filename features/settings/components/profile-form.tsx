"use client"

import { useEffect } from "react"
import { useFieldArray, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { PlusIcon, XIcon } from "lucide-react"
import { toast } from "sonner"
import { z } from "zod"

import { Button } from "@/components/ui/button"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { useProfile, useSaveProfile } from "@/features/resumes/api/resumes"
import { readLinks } from "@/features/resumes/lib/build"

const optional = (max: number, message: string) => z.string().trim().max(max, message)

const profileSchema = z.object({
  full_name: optional(120, "Keep the name under 120 characters."),
  email: z
    .string()
    .trim()
    .max(254, "That email is too long.")
    .refine((v) => !v || z.email().safeParse(v).success, "Enter an email like name@example.com."),
  phone: optional(40, "Keep the phone number under 40 characters."),
  location: optional(120, "Keep the location under 120 characters."),
  links: z
    .array(
      z.object({
        url: z
          .string()
          .trim()
          .max(300, "Keep the link under 300 characters.")
          .refine((v) => /^https?:\/\/\S+$/i.test(v), "Enter a full link starting with https://"),
      }),
    )
    .max(6),
})

type ProfileValues = z.infer<typeof profileSchema>

/** Profile (TAD 4.1): the contact header new resumes start with. */
export function ProfileForm() {
  const profile = useProfile()
  const save = useSaveProfile()
  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { full_name: "", email: "", phone: "", location: "", links: [] },
  })
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = form
  const links = useFieldArray({ control, name: "links" })

  useEffect(() => {
    if (profile.data !== undefined)
      reset({
        full_name: profile.data?.full_name ?? "",
        email: profile.data?.email ?? "",
        phone: profile.data?.phone ?? "",
        location: profile.data?.location ?? "",
        links: readLinks(profile.data?.links).map((l) => ({ url: l.url })),
      })
  }, [profile.data, reset])

  if (profile.isPending) return <Skeleton className="h-72" />
  if (profile.isError)
    return (
      <p role="alert" className="font-bold">
        Couldn&apos;t load your profile.
      </p>
    )

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={handleSubmit(async (values) => {
        try {
          await save.mutateAsync({
            full_name: values.full_name || null,
            email: values.email || null,
            phone: values.phone || null,
            location: values.location || null,
            links: values.links.map((l) => ({ label: "", url: l.url })),
          })
          toast.success("Profile saved. New resumes will use it.")
        } catch {
          toast.error("Couldn't save your profile. Try again.")
        }
      })}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="profile-name" label="Full name" error={errors.full_name?.message}>
          {(a) => <Input {...a} autoComplete="name" {...register("full_name")} />}
        </Field>
        <Field id="profile-email" label="Email" error={errors.email?.message}>
          {(a) => <Input {...a} type="email" autoComplete="email" {...register("email")} />}
        </Field>
        <Field id="profile-phone" label="Phone" error={errors.phone?.message}>
          {(a) => <Input {...a} type="tel" autoComplete="tel" {...register("phone")} />}
        </Field>
        <Field id="profile-location" label="Location" error={errors.location?.message} hint="City and region is enough.">
          {(a) => <Input {...a} autoComplete="address-level2" {...register("location")} />}
        </Field>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-bold">
          Links <span className="text-xs font-semibold text-pow-muted">(optional, e.g. portfolio or LinkedIn)</span>
        </legend>
        {links.fields.map((field, i) => {
          const error = errors.links?.[i]?.url?.message
          return (
            <div key={field.id} className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <Label htmlFor={`profile-link-${i}`} className="sr-only">
                  Link {i + 1}
                </Label>
                <Input
                  id={`profile-link-${i}`}
                  type="url"
                  inputMode="url"
                  placeholder="https://"
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `profile-link-${i}-error` : undefined}
                  {...register(`links.${i}.url`)}
                />
                <Button type="button" variant="ghost" size="icon" aria-label={`Remove link ${i + 1}`} onClick={() => links.remove(i)}>
                  <XIcon aria-hidden />
                </Button>
              </div>
              {error && (
                <p id={`profile-link-${i}-error`} className="flex items-start gap-2 text-sm font-bold">
                  <span aria-hidden className="mt-1 inline-block size-2.5 shrink-0 bg-pow-red" />
                  {error}
                </p>
              )}
            </div>
          )
        })}
        {links.fields.length < 6 && (
          <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => links.append({ url: "" })}>
            <PlusIcon aria-hidden /> Add a link
          </Button>
        )}
      </fieldset>
      <p className="text-sm font-medium text-pow-muted">
        New resumes copy these details. Resumes you&apos;ve already made keep their own copy. Your contact details are
        never sent to the AI.
      </p>
      <Button type="submit" className="self-start" disabled={isSubmitting || !isDirty}>
        {isSubmitting ? "Saving…" : "Save profile"}
      </Button>
    </form>
  )
}
