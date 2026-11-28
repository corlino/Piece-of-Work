import { describe, expect, it } from "vitest"

import { daysUntil, deadlineReminder, todayIso } from "./dates"

const now = new Date(2026, 10, 28, 15, 30) // 28 Nov 2026, local time

describe("todayIso / daysUntil", () => {
  it("uses the local calendar date", () => {
    expect(todayIso(now)).toBe("2026-11-28")
    expect(daysUntil("2026-11-28", now)).toBe(0)
    expect(daysUntil("2026-12-01", now)).toBe(3)
    expect(daysUntil("2026-11-27", now)).toBe(-1)
  })
})

describe("deadlineReminder", () => {
  const interested = (deadline: string | null) => ({ deadline, status: "interested" })

  it("is silent with no deadline, far deadlines, or once applied", () => {
    expect(deadlineReminder(interested(null), now)).toBeNull()
    expect(deadlineReminder(interested("2027-01-30"), now)).toBeNull()
    expect(deadlineReminder({ deadline: "2026-11-29", status: "applied" }, now)).toBeNull()
  })

  it("counts down and flags the last few days", () => {
    expect(deadlineReminder(interested("2026-12-08"), now)).toEqual({
      label: "Deadline in 10 days",
      urgent: false,
    })
    expect(deadlineReminder(interested("2026-12-01"), now)).toEqual({
      label: "Deadline in 3 days",
      urgent: true,
    })
    expect(deadlineReminder(interested("2026-11-29"), now)).toEqual({
      label: "Deadline tomorrow",
      urgent: true,
    })
    expect(deadlineReminder(interested("2026-11-28"), now)).toEqual({ label: "Deadline today", urgent: true })
    expect(deadlineReminder(interested("2026-11-20"), now)?.label).toMatch(/^Deadline passed/)
  })
})
