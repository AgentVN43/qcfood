import { describe, expect, it } from 'vitest';
import { reorder } from './reorder';

const stops = (...orders: number[]) => orders.map((sortOrder, i) => ({ id: 'abc'[i]!, sortOrder }));
const apply = (list: { id: string; sortOrder: number }[], changes: { id: string; sortOrder: number }[]) =>
  list
    .map((s) => changes.find((c) => c.id === s.id) ?? s)
    .sort((x, y) => x.sortOrder - y.sortOrder)
    .map((s) => s.id);

describe('reorder', () => {
  it('swaps with the neighbour even when nothing was ordered before', () => {
    const list = stops(0, 0, 0);
    expect(apply(list, reorder(list, 'c', -1))).toEqual(['a', 'c', 'b']);
    expect(apply(list, reorder(list, 'a', 1))).toEqual(['b', 'a', 'c']);
  });

  it('keeps a stop added later at the end', () => {
    const list = stops(0, 0);
    expect(reorder(list, 'a', 1).every((c) => c.sortOrder < 0)).toBe(true);
  });

  it('writes only the rows that change', () => {
    expect(reorder(stops(-3, -2, -1), 'a', 1)).toEqual([
      { id: 'b', sortOrder: -3 },
      { id: 'a', sortOrder: -2 },
    ]);
  });

  it('does nothing at the ends or for an unknown stop', () => {
    const list = stops(0, 0);
    expect(reorder(list, 'a', -1)).toEqual([]);
    expect(reorder(list, 'b', 1)).toEqual([]);
    expect(reorder(list, 'zz', 1)).toEqual([]);
  });
});
