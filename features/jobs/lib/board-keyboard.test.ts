import { describe, expect, it } from "vitest"

import type { ClientRect, DroppableContainer } from "@dnd-kit/core"

import { boardCollision, neighbourColumn } from "./board-keyboard"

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

describe("boardCollision", () => {
  const rect = (left: number, top: number, width: number, height: number): ClientRect => ({
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  })
  // Applied is tall (it holds cards); Interview is empty and short.
  const rects = new Map<string, ClientRect>([
    ["interested", rect(0, 0, 260, 200)],
    ["applied", rect(300, 0, 260, 900)],
    ["applied-card", rect(308, 40, 244, 120)],
    ["interview", rect(600, 0, 260, 120)],
  ])
  const containers = [...rects.keys()].map((id) => ({ id }) as DroppableContainer)
  const over = (collisionRect: ClientRect, pointer: { x: number; y: number } | null) =>
    boardCollision({
      active: { id: "card" } as never,
      collisionRect,
      droppableRects: rects as never,
      droppableContainers: containers,
      pointerCoordinates: pointer,
    })[0]?.id

  it("keeps a keyboard drag in the column it was moved to, even next to a short empty one", () => {
    expect(over(rect(300, 0, 244, 120), null)).toMatch(/^applied/)
  })

  it("falls back to the nearest target when nothing overlaps", () => {
    expect(over(rect(2000, 0, 244, 120), null)).toBe("interview")
  })
})
