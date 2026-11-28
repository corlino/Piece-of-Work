import type { Metadata } from "next"
import { Archivo_Black, Manrope } from "next/font/google"

import { Toaster } from "@/components/ui/sonner"
import "./globals.css"

const archivoBlack = Archivo_Black({
  variable: "--font-archivo-black",
  weight: "400", // single weight; the heaviness is the typeface itself
  subsets: ["latin"],
})

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
})

export const metadata: Metadata = {
  title: {
    default: "Piece of Work",
    template: "%s · Piece of Work",
  },
  description: "Track job applications and build tailored resumes.",
  robots: { index: false, follow: false },
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${archivoBlack.variable} ${manrope.variable} h-full`}>
      <body className="flex min-h-full flex-col">
        {children}
        <Toaster position="bottom-right" />
      </body>
    </html>
  )
}
