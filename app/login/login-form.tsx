"use client"

import { useActionState } from "react"
import { useSearchParams } from "next/navigation"

import { signIn, type SignInState } from "@/lib/auth/actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

const initialState: SignInState = { error: null }

export function LoginForm() {
  const searchParams = useSearchParams()
  const [state, formAction, pending] = useActionState(signIn, initialState)
  const errorId = "password-error"

  return (
    <form action={formAction} className="mt-6 flex flex-col gap-5" noValidate>
      <input type="hidden" name="next" value={searchParams.get("next") ?? ""} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          autoFocus
          required
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? errorId : undefined}
        />
        {state.error && (
          <p id={errorId} role="alert" className="flex items-start gap-2 text-sm font-bold">
            <span aria-hidden className="mt-0.5 inline-block size-3 shrink-0 bg-pow-red" />
            {state.error}
          </p>
        )}
      </div>
      <Button type="submit" size="lg" disabled={pending} aria-busy={pending || undefined}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  )
}
