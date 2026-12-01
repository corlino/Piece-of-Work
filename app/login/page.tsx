import type { Metadata } from "next"

import { Suspense } from "react"

import { LogoMark } from "@/components/shell/logo-mark"

import { LoginForm } from "./login-form"

export const metadata: Metadata = { title: "Sign in" }

export default function LoginPage() {
  return (
    <div className="grid min-h-dvh pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] md:grid-cols-[1.1fr_1fr]">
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
        <LogoMark variant="white" className="absolute right-8 bottom-8 h-40 xl:h-52" />
        <p className="font-display absolute bottom-8 left-8 text-2xl leading-none uppercase">
          Get your work
          <br />
          out there.
        </p>
      </div>

      <main className="flex items-center justify-center bg-pow-off-white px-4 py-12">
        <div className="w-full max-w-sm border-3 border-pow-black bg-pow-white p-8 shadow-brutal-lg">
          <div className="flex items-center gap-3">
            <LogoMark priority className="h-14" />
            <p className="font-display text-3xl leading-[0.9] uppercase md:hidden">
              Piece of <span className="text-pow-red">Work</span>
            </p>
          </div>
          <h1 className="mt-6 text-2xl font-extrabold md:mt-0">Sign in</h1>
          <Suspense fallback={<div className="mt-6 h-40" aria-hidden />}>
            <LoginForm />
          </Suspense>
        </div>
      </main>
    </div>
  )
}
