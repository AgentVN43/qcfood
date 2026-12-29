import { describe, expect, it } from 'vitest';
import type { TripExpense, TripPlaceItem } from '@/types';
import { groupTaste, lessonsFrom, summarizeTrip, type SummaryInput } from './tripSummary';

const item = (id: string, dayNumber: number | null = 1, status = 'planned') =>
  ({ id, dayNumber, status }) as TripPlaceItem;
const spent = (amount: number, category: string, expenseDate: string) =>
  ({ amount, category, expenseDate }) as TripExpense;
const run = (over: Partial<SummaryInput> = {}) =>
  summarizeTrip({
    dayDates: ['2026-06-12', '2026-06-13'],
    memberCount: 2,
    budget: null,
    items: [],
    expenses: [],
    reached: new Set(),
    skipped: new Set(),
    unpricedCount: 0,
    ...over,
  });
const ids = (n: number, prefix: string) => Array.from({ length: n }, (_, i) => `${prefix}${i}`);

describe('summarizeTrip', () => {
  it('adds up the money, and keeps a ticket bought beforehand out of the days', () => {
    const stats = run({
      budget: 1_000_000,
      expenses: [
        spent(900_000, 'transport', '2026-05-01'),
        spent(200_000, 'food', '2026-06-12'),
        spent(300_000, 'food', '2026-06-13'),
      ],
    });
    expect(stats.total).toBe(1_400_000);
    expect(stats.perPersonDay).toBe(350_000);
    expect(stats.left).toBe(-400_000);
    expect(stats.topCategory).toEqual({ label: 'Di chuyển', amount: 900_000, percent: 64 });
    expect(stats.topDay).toEqual({ day: 2, amount: 300_000 });
  });

  it('tells a stop nobody answered for from one that was dropped', () => {
    const stats = run({
      items: [item('a'), item('b'), item('c', 2), item('later', null), item('x', 1, 'inbox')],
      reached: new Set(['a']),
      skipped: new Set(['a', 'b']),
    });
    expect([stats.reachedCount, stats.planned]).toEqual([1, 4]);
    expect(stats.missed.map((i) => i.id)).toEqual(['b']);
    expect(stats.undecided.map((i) => i.id)).toEqual(['c', 'later']);
    expect(stats.days).toEqual([
      { day: 1, planned: 2, reached: 1 },
      { day: 2, planned: 1, reached: 0 },
    ]);
  });

  it('survives an empty trip', () => {
    const stats = run({ dayDates: [], memberCount: 0 });
    expect(stats).toMatchObject({ total: 0, perPersonDay: 0, topCategory: null, topDay: null });
    expect(lessonsFrom(stats)).toEqual([]);
  });
});

describe('lessonsFrom', () => {
  const day1 = ids(8, 'a');
  const day2 = ids(4, 'b');
  const items = [...day1.map((id) => item(id, 1)), ...day2.map((id) => item(id, 2))];
  const reached = new Set([...day1.slice(0, 4), ...day2]);

  it('points at the overfull day, but only once every stop is answered for', () => {
    expect(lessonsFrom(run({ items, reached }))).toEqual([]);
    const [pace] = lessonsFrom(run({ items, reached, skipped: new Set(day1.slice(4)) }));
    expect(pace).toContain('Ngày 1 xếp 8 điểm, đi được 4');
    expect(pace).toContain('4 điểm một ngày');
  });

  it('says so when everything planned happened', () => {
    const [pace] = lessonsFrom(run({ items, reached: new Set([...day1, ...day2]) }));
    expect(pace).toContain('Đi đủ cả 12 điểm');
  });

  it('calls out overspending always, and a surplus only when no amount is missing', () => {
    const expenses = [spent(400_000, 'food', '2026-06-12')];
    expect(lessonsFrom(run({ expenses, budget: 300_000, unpricedCount: 2 }))[0]).toMatch(
      /vượt ngân sách 100\.000.*Ăn uống \(100%\).*100k một người/
    );
    expect(lessonsFrom(run({ expenses, budget: 900_000, unpricedCount: 1 }))).toEqual([]);
    expect(lessonsFrom(run({ expenses, budget: 900_000 }))[0]).toContain('Còn dư 500.000');
    expect(lessonsFrom(run({ expenses }))[0]).toContain('chưa đặt ngân sách');
  });
});

it('ranks places by the scores the group gave, ignoring reviews without one', () => {
  const rate = (placeId: string, rating: number | null) => ({ placeId, reviewerId: 'x', rating });
  expect(
    groupTaste([rate('ok', 50), rate('good', 70), rate('best', 100), rate('bad', 0), rate('none', null)])
  ).toEqual({ loved: ['best', 'good'], avoid: ['bad'] });
});
