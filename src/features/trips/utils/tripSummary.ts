import { formatVnd, formatVndShort } from '@/lib/format';
import { travelCategory } from '@/lib/travelCategories';
import { totalsByCategory } from '@/features/expenses/utils/splitCalculator';
import type { TripExpense, TripPlaceItem } from '@/types';

export interface SummaryInput {
  /** ISO date of each day of the trip. */
  dayDates: readonly string[];
  memberCount: number;
  budget: number | null;
  items: readonly TripPlaceItem[];
  expenses: readonly TripExpense[];
  /** Stops anyone on the trip reached. */
  reached: ReadonlySet<string>;
  /** Stops someone said they were not going to. */
  skipped: ReadonlySet<string>;
  /** Stops reached with no amount written down. */
  unpricedCount: number;
}

export interface DayPace {
  day: number;
  planned: number;
  reached: number;
}

export interface TripStats {
  total: number;
  /** One person's share of one day. */
  perPersonDay: number;
  /** Budget minus spending; null when no budget was set. */
  left: number | null;
  topCategory: { label: string; amount: number; percent: number } | null;
  /** Spending on the trip's own days; a ticket bought a month before is no day of it. */
  topDay: { day: number; amount: number } | null;
  planned: number;
  reachedCount: number;
  days: DayPace[];
  /** Nobody has said whether these happened. */
  undecided: TripPlaceItem[];
  /** Somebody said no, and nobody went. */
  missed: TripPlaceItem[];
  unpricedCount: number;
}

export function summarizeTrip(input: SummaryInput): TripStats {
  const { dayDates, items, reached, skipped, budget } = input;
  const expenses = [...input.expenses];
  const { total, byCategory } = totalsByCategory(expenses);

  const [categoryId, categoryAmount] =
    Object.entries(byCategory).sort((a, b) => b[1] - a[1])[0] ?? [];

  const spentOn = dayDates.map((date) =>
    expenses.reduce((sum, e) => (e.expenseDate === date ? sum + e.amount : sum), 0)
  );
  const most = Math.max(0, ...spentOn);

  const planned = items.filter((i) => i.status === 'planned');
  const days = dayDates
    .map((_, index) => {
      const stops = planned.filter((i) => i.dayNumber === index + 1);
      return {
        day: index + 1,
        planned: stops.length,
        reached: stops.filter((i) => reached.has(i.id)).length,
      };
    })
    .filter((d) => d.planned > 0);

  const notReached = planned.filter((i) => !reached.has(i.id));
  return {
    total,
    perPersonDay: total / Math.max(1, input.memberCount) / Math.max(1, dayDates.length),
    left: budget === null || budget <= 0 ? null : budget - total,
    topCategory:
      categoryId !== undefined && categoryAmount !== undefined
        ? {
            label: travelCategory(categoryId).label,
            amount: categoryAmount,
            percent: Math.round((categoryAmount / total) * 100),
          }
        : null,
    topDay: most > 0 ? { day: spentOn.indexOf(most) + 1, amount: most } : null,
    planned: planned.length,
    reachedCount: planned.length - notReached.length,
    days,
    undecided: notReached.filter((i) => !skipped.has(i.id)),
    missed: notReached.filter((i) => skipped.has(i.id)),
    unpricedCount: input.unpricedCount,
  };
}

/** A day is overfull when at least this many were planned and few happened. */
const FULL_DAY = 4;

/**
 * What the numbers say about the next trip: at most one line on pace and one on
 * money. Nothing is claimed from half the data — pace waits until every stop is
 * answered for, and "under budget" until every reached stop has its amount.
 */
export function lessonsFrom(stats: TripStats): string[] {
  const out: string[] = [];
  const { days, left, topCategory, perPersonDay, total } = stats;

  if (stats.undecided.length === 0 && days.length > 0) {
    const pace = Math.max(
      1,
      Math.round(days.reduce((sum, d) => sum + d.reached, 0) / days.length)
    );
    const worst = [...days].sort((a, b) => b.planned - b.reached - (a.planned - a.reached))[0]!;
    if (worst.planned >= FULL_DAY && worst.reached <= worst.planned * 0.6) {
      out.push(
        `Ngày ${worst.day} xếp ${worst.planned} điểm, đi được ${worst.reached}. Trung bình nhóm đi ${pace} điểm một ngày, chuyến sau xếp quanh mức đó.`
      );
    } else if (stats.planned >= 3 && stats.reachedCount === stats.planned) {
      out.push(`Đi đủ cả ${stats.planned} điểm. Nhịp ${pace} điểm một ngày hợp với nhóm.`);
    }
  }

  const rate = `${formatVndShort(perPersonDay)} một người mỗi ngày`;
  if (left !== null && left < 0) {
    out.push(
      `Chi vượt ngân sách ${formatVnd(-left)}${
        topCategory ? `, tốn nhất là ${topCategory.label} (${topCategory.percent}%)` : ''
      }. Chuyến tương tự nên tính khoảng ${rate}.`
    );
  } else if (stats.unpricedCount === 0 && total > 0) {
    if (left === null) {
      out.push(`Chuyến này chưa đặt ngân sách. Lần sau có thể lấy mốc ${rate}.`);
    } else if (left >= total * 0.25) {
      out.push(`Còn dư ${formatVnd(left)}. Chuyến tương tự chỉ cần khoảng ${rate}.`);
    }
  }
  return out;
}

export interface GroupRating {
  placeId: string;
  reviewerId: string;
  rating: number | null;
}

/** Places the group would go back to, and ones it would not, by their own scores. */
export function groupTaste(ratings: readonly GroupRating[]): { loved: string[]; avoid: string[] } {
  const scores = new Map<string, number[]>();
  for (const { placeId, rating } of ratings) {
    if (rating !== null) scores.set(placeId, [...(scores.get(placeId) ?? []), rating]);
  }
  const ranked = [...scores]
    .map(([id, all]) => ({ id, avg: all.reduce((a, b) => a + b, 0) / all.length }))
    .sort((a, b) => b.avg - a.avg);
  return {
    loved: ranked.filter((r) => r.avg >= 70).map((r) => r.id),
    avoid: ranked.filter((r) => r.avg <= 30).map((r) => r.id),
  };
}
