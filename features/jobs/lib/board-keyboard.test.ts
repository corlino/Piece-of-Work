import { describe, expect, it } from "vitest"

import { neighbourColumn } from "./board-keyboard"

const cols = [
  { id: "applied", left: 300, top: 0, width: 260 },
  { id: "interested", left: 0, top: 0, width: 260 },
  { id: "interview", left: 600, top: 0, width: 260 },
]

describe("neighbourColumn", () => {
  it("moves right and left by one column", () => {
    expect(neighbourColumn(cols, 130, 1)?.id).toBe("applied")
    expect(neighbourColumn(cols, 430, 1)?.id).toBe("interview")
    expect(neighbourColumn(cols, 430, -1)?.id).toBe("interested")
  })

  it("stops at the edges", () => {
    expect(neighbourColumn(cols, 130, -1)).toBeUndefined()
    expect(neighbourColumn(cols, 730, 1)).toBeUndefined()
  })

  it("tolerates a card measured slightly off or in a gap", () => {
    expect(neighbourColumn(cols, 129, 1)?.id).toBe("applied")
    expect(neighbourColumn(cols, 275, 1)?.id).toBe("applied") // gap, nearer Interested
  })

  it("handles no columns", () => {
    expect(neighbourColumn([], 0, 1)).toBeUndefined()
  })
})
