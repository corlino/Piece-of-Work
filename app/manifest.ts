import type { MetadataRoute } from "next"

/**
 * Web app manifest: added to the iPhone Home Screen, the app opens full
 * screen without Safari's address bar and toolbar ("standalone").
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Piece of Work",
    short_name: "Piece of Work",
    description: "Track job applications and build tailored resumes and cover letters.",
    start_url: "/jobs",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  }
}
