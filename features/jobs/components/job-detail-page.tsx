"use client"

import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { ArrowLeftIcon } from "lucide-react"

import { JobDetail } from "./job-detail"

export function JobDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <Link
        href="/jobs"
        className="flex items-center gap-2 self-start text-sm font-bold underline decoration-2 underline-offset-4"
      >
        <ArrowLeftIcon aria-hidden className="size-4" />
        Back to the board
      </Link>
      <JobDetail jobId={id} titleAs="h1" onDeleted={() => router.push("/jobs")} />
    </div>
  )
}
