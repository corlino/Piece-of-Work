import {
  closestCorners,
  KeyboardCode,
  rectIntersection,
  type CollisionDetection,
  type KeyboardCoordinateGetter,
} from "@dnd-kit/core"
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable"

import { isJobStatus } from "./stages"

type Rect = { left: number; top: number; width: number }

/**
 * Keyboard dragging on the board. Left and Right jump to the neighbouring
 * stage column; Up and Down reorder within a column (dnd-kit's default).
 *
 * dnd-kit's own Left/Right compares left edges strictly, so a card that was
 * measured 1px off (for example while its hover lift was showing) treats the
 * cards below it as "to the right". Choosing the column by the card's centre
 * avoids that.
 */
export const boardKeyboardCoordinates: KeyboardCoordinateGetter = (event, args) => {
  if (event.code !== KeyboardCode.Left && event.code !== KeyboardCode.Right) {
    return sortableKeyboardCoordinates(event, args)
  }
  event.preventDefault()
  const { collisionRect, droppableRects } = args.context
  if (!collisionRect) return undefined

  const columns: Rect[] = []
  for (const [id, rect] of droppableRects) if (isJobStatus(id)) columns.push(rect)
  const target = neighbourColumn(columns, collisionRect.left + collisionRect.width / 2, event.code === KeyboardCode.Right ? 1 : -1)
  return target ? { x: target.left, y: target.top } : undefined
}

/** The column next to the one containing `centreX`, in `direction`. */
export function neighbourColumn<T extends Rect>(columns: T[], centreX: number, direction: 1 | -1): T | undefined {
  const sorted = [...columns].sort((a, b) => a.left - b.left)
  if (sorted.length === 0) return undefined
  let current = sorted.findIndex((c) => centreX >= c.left && centreX <= c.left + c.width)
  if (current < 0) {
    // In a gap between columns: start from the nearest one.
    current = sorted.reduce(
      (best, c, i) =>
        Math.abs(c.left + c.width / 2 - centreX) < Math.abs(sorted[best].left + sorted[best].width / 2 - centreX)
          ? i
          : best,
      0,
    )
  }
  return sorted[current + direction]
}

/**
 * Which column or card a drag is over. Pointer and touch use closest corners.
 * A keyboard drag is placed at the target column's top-left, and closest
 * corners there can pick a short empty column further along over a tall one
 * full of cards, skipping a stage. So the keyboard uses the largest overlap.
 */
export const boardCollision: CollisionDetection = (args) => {
  if (args.pointerCoordinates) return closestCorners(args)
  const overlapping = rectIntersection(args)
  return overlapping.length > 0 ? overlapping : closestCorners(args)
}
