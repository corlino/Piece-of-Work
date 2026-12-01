import type { Metadata, Viewport } from "next"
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
  // Home Screen app (iPhone): full screen, with a white status bar and dark text.
  appleWebApp: { capable: true, title: "Piece of Work", statusBarStyle: "default" },
  // Older iOS versions read only Apple's own name for "capable".
  other: { "apple-mobile-web-app-capable": "yes" },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Use the whole screen; safe-area padding keeps content clear of the home indicator and notch.
  viewportFit: "cover",
  themeColor: "#ffffff",
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${archivoBlack.variable} ${manrope.variable} h-full`}>
      <body className="flex min-h-full flex-col">
        {children}
        {/* Phones: above the bottom bar and the home indicator. */}
        <Toaster position="bottom-right" mobileOffset={{ bottom: "calc(5.5rem + env(safe-area-inset-bottom))" }} />
      </body>
    </html>
  )
}
