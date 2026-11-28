import type { Metadata } from "next"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export const metadata: Metadata = { title: "Sign in" }

export default function LoginPage() {
  return (
    <div className="grid min-h-dvh md:grid-cols-[1.1fr_1fr]">
      {/* Graphic motif panel (style guide 10.2): oversized, cropped red type. */}
      <div
        aria-hidden
        className="relative hidden overflow-hidden border-r-3 border-pow-black bg-pow-white md:block"
      >
        <div className="font-display absolute -top-10 -left-6 text-[13rem] leading-[0.8] tracking-tighter text-pow-red uppercase select-none lg:text-[17rem]">
          Piece
          <br />
          of
          <br />
          Work
        </div>
        <p className="font-display absolute bottom-8 left-8 text-2xl leading-none uppercase">
          Get your work
          <br />
          out there.
        </p>
      </div>

      <main className="flex items-center justify-center bg-pow-off-white px-4 py-12">
        <div className="w-full max-w-sm border-3 border-pow-black bg-pow-white p-8 shadow-brutal-lg">
          <p className="font-display text-3xl leading-[0.9] uppercase md:hidden">
            Piece of <span className="text-pow-red">Work</span>
          </p>
          <h1 className="mt-6 text-2xl font-extrabold md:mt-0">Sign in</h1>
          {/* Placeholder: Supabase password sign-in is wired up in M1. */}
          <form className="mt-6 flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <Label htmlFor="password" className="text-sm font-bold">
                Password
              </Label>
              <Input id="password" name="password" type="password" autoComplete="current-password" required />
            </div>
            <Button type="submit" size="lg" disabled>
              Sign in
            </Button>
            <p className="text-sm font-medium text-pow-muted">Sign-in is connected in milestone M1.</p>
          </form>
        </div>
      </main>
    </div>
  )
}
