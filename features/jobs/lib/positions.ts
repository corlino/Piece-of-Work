/**
 * Card ordering within a column (TAD 4.4). Each card has a float position;
 * dropping between two cards takes their midpoint, so a move writes one row.
 * When neighbours get too close to split, the column is renumbered.
 */

export const POSITION_STEP = 1024
/** Below this gap a midpoint loses precision, so renumber instead. */
export const MIN_GAP = 1e-6

type Positioned = { id: string; position: number }

/**
 * Position for a card placed at `index` in `column` (the column's cards in
 * order, not including the moving card). Returns null when the neighbours are
 * too close and the column needs renumbering first.
 */
export function positionAt(column: Positioned[], index: number): number | null {
  const before = column[index - 1]
  const after = column[index]

  if (!before && !after) return POSITION_STEP
  if (!before) return after.position - POSITION_STEP
  if (!after) return before.position + POSITION_STEP

  const gap = after.position - before.position
  if (gap < MIN_GAP) return null
  return before.position + gap / 2
}

/** Evenly spaced positions for a column, keeping its current order. */
export function renumber<T extends Positioned>(column: T[]): T[] {
  return column.map((card, i) => ({ ...card, position: (i + 1) * POSITION_STEP }))
}

/** Position for a new card at the top of a column. */
export function topPosition(column: Positioned[]): number {
  const first = column[0]
  return first ? first.position - POSITION_STEP : POSITION_STEP
}

export function byPosition<T extends Positioned>(a: T, b: T) {
  return a.position - b.position
}
