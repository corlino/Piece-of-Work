import { describe, expect, it } from "vitest"

import { MIN_GAP, POSITION_STEP, positionAt, renumber, topPosition } from "./positions"

const col = (...positions: number[]) => positions.map((position, i) => ({ id: `c${i}`, position }))

describe("positionAt", () => {
  it("starts an empty column at one step", () => {
    expect(positionAt([], 0)).toBe(POSITION_STEP)
  })

  it("goes one step before the first card or after the last", () => {
    expect(positionAt(col(1000, 2000), 0)).toBe(1000 - POSITION_STEP)
    expect(positionAt(col(1000, 2000), 2)).toBe(2000 + POSITION_STEP)
  })

  it("takes the midpoint between neighbours", () => {
    expect(positionAt(col(1000, 2000), 1)).toBe(1500)
  })

  it("asks for a renumber when neighbours are too close", () => {
    expect(positionAt(col(1, 1 + MIN_GAP / 2), 1)).toBeNull()
  })

  it("keeps splitting correctly many times before needing a renumber", () => {
    let low = 0
    const high = POSITION_STEP
    for (let i = 0; i < 30; i++) {
      const p = positionAt(col(low, high), 1)
      expect(p).not.toBeNull()
      expect(p!).toBeGreaterThan(low)
      expect(p!).toBeLessThan(high)
      low = p!
    }
  })
})

describe("renumber", () => {
  it("spaces cards evenly and keeps their order", () => {
    expect(renumber(col(5, 5.0000001, 9)).map((c) => c.position)).toEqual([
      POSITION_STEP,
      2 * POSITION_STEP,
      3 * POSITION_STEP,
    ])
  })
})

describe("topPosition", () => {
  it("places a new card above the first", () => {
    expect(topPosition(col(3000))).toBe(3000 - POSITION_STEP)
    expect(topPosition([])).toBe(POSITION_STEP)
  })
})
