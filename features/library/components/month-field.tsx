"use client"

import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
]

type MonthFieldProps = {
  id: string
  label: string
  /** "YYYY-MM", a partial "YYYY-" / "-MM", or "". */
  value: string
  onChange: (value: string) => void
  error?: string
  disabled?: boolean
}

/**
 * Month and year, as a month select plus a year box. Native month inputs
 * aren't supported in Safari or Firefox on desktop, and résumés only need
 * month precision.
 */
export function MonthField({ id, label, value, onChange, error, disabled }: MonthFieldProps) {
  const [year = "", month = ""] = value.split("-")
  const errorId = error ? `${id}-error` : undefined

  function update(nextYear: string, nextMonth: string) {
    onChange(nextYear || nextMonth ? `${nextYear}-${nextMonth}` : "")
  }

  return (
    <fieldset className="flex min-w-0 flex-col gap-2" aria-describedby={errorId} disabled={disabled}>
      <legend className="mb-2 flex items-center gap-1.5 text-sm leading-none font-bold">
        {label}
        <span className="text-xs font-semibold text-pow-muted">(optional)</span>
      </legend>
      <div className="flex gap-2">
        <NativeSelect
          id={`${id}-month`}
          aria-label={`${label}: month`}
          aria-invalid={error ? true : undefined}
          className="min-w-0 flex-1"
          value={month}
          onChange={(e) => update(year, e.target.value)}
        >
          <option value="">Month</option>
          {MONTH_NAMES.map((m, i) => (
            <option key={m} value={String(i + 1).padStart(2, "0")}>
              {m}
            </option>
          ))}
        </NativeSelect>
        <Input
          id={`${id}-year`}
          aria-label={`${label}: year`}
          aria-invalid={error ? true : undefined}
          className="w-24"
          inputMode="numeric"
          autoComplete="off"
          placeholder="Year"
          maxLength={4}
          value={year}
          onChange={(e) => update(e.target.value.replace(/\D/g, "").slice(0, 4), month)}
        />
      </div>
      {error && (
        <p id={errorId} className="flex items-start gap-2 text-sm font-bold">
          <span aria-hidden className="mt-1 inline-block size-2.5 shrink-0 bg-pow-red" />
          {error}
        </p>
      )}
    </fieldset>
  )
}
