/**
 * Moving one stop up or down within its own buổi.
 *
 * Returns only the rows whose `sort_order` changes. Numbers are written below
 * zero because a newly added stop is stored with 0: it then lands at the end of
 * its buổi instead of somewhere in the middle of an order someone chose.
 */
export function reorder<T extends { id: string; sortOrder: number }>(
  siblings: readonly T[],
  id: string,
  direction: -1 | 1
): { id: string; sortOrder: number }[] {
  const from = siblings.findIndex((s) => s.id === id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= siblings.length) return [];
  const next = [...siblings];
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next
    .map((s, index) => ({ id: s.id, before: s.sortOrder, sortOrder: index - next.length }))
    .filter((s) => s.before !== s.sortOrder)
    .map(({ id: itemId, sortOrder }) => ({ id: itemId, sortOrder }));
}
