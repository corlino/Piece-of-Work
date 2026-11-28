"use server"

import { redirect } from "next/navigation"
import { z } from "zod"

import { createClient } from "@/lib/supabase/server"

import { safeNextPath } from "./paths"

export type SignInState = { error: string | null }

const SignInInput = z.object({
  password: z.string().min(1, "Enter your password."),
  next: z.string().optional(),
})

/**
 * Password-only sign-in (PRD D1, TAD 9.1). The form sends only a password;
 * the owner's email comes from the server environment. Public sign-ups are
 * off in Supabase, and Supabase rate-limits failed attempts.
 */
export async function signIn(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const parsed = SignInInput.safeParse({
    password: formData.get("password"),
    next: formData.get("next") ?? undefined,
  })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Enter your password." }
  }

  const email = process.env.OWNER_EMAIL
  if (!email) {
    console.error("OWNER_EMAIL is not set")
    return { error: "Sign-in isn't configured yet. Set OWNER_EMAIL on the server." }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password: parsed.data.password,
  })

  if (error) {
    if (error.status === 429) {
      return { error: "Too many attempts. Wait a minute and try again." }
    }
    // Never reveal whether the account exists or which part was wrong.
    return { error: "That password didn't work. Try again." }
  }

  redirect(safeNextPath(parsed.data.next))
}

export async function signOut() {
  const supabase = await createClient()
  // Sign out this device only; other devices stay signed in.
  await supabase.auth.signOut({ scope: "local" })
  redirect("/login")
}
