import * as React from "react"
import { cn } from "cn"

import { Label } from "./label"

type FieldProps = {
  id: string
  label: string
  error?: string
  hint?: string
  required?: boolean
  className?: string
  /** Render the control; spread the props onto the input element. */
  children: (control: {
    id: string
    "aria-invalid"?: true
    "aria-describedby"?: string
    "aria-required"?: true
  }) => React.ReactNode
}

/**
 * Label + control + hint + error, wired together for screen readers
 * (TAD 9.3: errors tied to fields with aria-describedby). Errors carry an
 * icon-like marker as well as text, never colour alone.
 */
export function Field({ id, label, error, hint, required, className, children }: FieldProps) {
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Label htmlFor={id}>
        {label}
        {required ? (
          <span aria-hidden className="text-pow-muted">
            *
          </span>
        ) : (
          <span className="text-xs font-semibold text-pow-muted">(optional)</span>
        )}
      </Label>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy,
        "aria-required": required ? true : undefined,
      })}
      {hint && (
        <p id={hintId} className="text-sm font-medium text-pow-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="flex items-start gap-2 text-sm font-bold">
          <span aria-hidden className="mt-1 inline-block size-2.5 shrink-0 bg-pow-red" />
          {error}
        </p>
      )}
    </div>
  )
}
