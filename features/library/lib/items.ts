import { sortItems } from "./search"

type Orderable = { id: string; sort_order: number; created_at: string }

/** sort_order for a new item added at the end of a list. */
export function nextSortOrder(items: Orderable[]): number {
  return items.reduce((max, i) => Math.max(max, i.sort_order), 0) + 1
}

/**
 * Move one item up or down a place. Returns the sort_order changes to save,
 * renumbering the list 1..n so ties from older data can't block a move.
 */
export function moveItem(items: Orderable[], id: string, direction: -1 | 1): { id: string; sort_order: number }[] {
  const list = sortItems(items)
  const from = list.findIndex((i) => i.id === id)
  const to = from + direction
  if (from < 0 || to < 0 || to >= list.length) return []
  ;[list[from], list[to]] = [list[to], list[from]]
  return list
    .map((item, index) => ({ id: item.id, sort_order: index + 1, before: item.sort_order }))
    .filter((p) => p.sort_order !== p.before)
    .map(({ id, sort_order }) => ({ id, sort_order }))
}
