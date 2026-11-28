import { redirect } from "next/navigation"

// No dashboard is specified yet, so the app opens on the Job Watch board.
export default function Home() {
  redirect("/jobs")
}
