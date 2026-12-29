import { datesBetween, localIso } from '@/lib/format';
import type { Trip, TripExpense, TripMember, TripPlaceItem } from '@/types';
import type { TripVisit } from '../services/tripVisitsService';

type Checkins = readonly { placeId: string; createdAt: number }[];

/**
 * The stops this person has reached on this trip. A check-in made on the place's
 * own page counts too when it falls on a day of the trip; one from last year
 * does not, or a favourite café would be ticked before anyone set off.
 */
export function reachedByMe(
  items: readonly TripPlaceItem[],
  visits: readonly TripVisit[],
  checkins: Checkins,
  trip: Pick<Trip, 'startDate' | 'endDate'>,
  myUserId: string | null
): Set<string> {
  const reached = new Set(
    visits.filter((v) => !v.skipped && v.userId === myUserId).map((v) => v.tripPlaceId)
  );
  const dates = datesBetween(trip.startDate, trip.endDate, 60);
  for (const { placeId, createdAt } of checkins) {
    const day = localIso(new Date(createdAt));
    if (day < trip.startDate || day > trip.endDate) continue;
    // One check-in is one stop: the same café on two mornings is not both done.
    const stops = items.filter((i) => i.status === 'planned' && i.placeId === placeId);
    if (stops.some((i) => reached.has(i.id))) continue;
    const stop = stops.find((i) => i.dayNumber !== null && dates[i.dayNumber - 1] === day) ?? stops[0];
    if (stop) reached.add(stop.id);
  }
  return reached;
}

/** Trip-mates who have reached a stop, by the name the trip knows them under. */
export function othersAt(
  itemId: string,
  visits: readonly TripVisit[],
  members: readonly TripMember[],
  myUserId: string | null
): string[] {
  const there = new Set(
    visits.filter((v) => v.tripPlaceId === itemId && !v.skipped).map((v) => v.userId)
  );
  return members
    .filter((m) => m.userId !== null && m.userId !== myUserId && there.has(m.userId))
    .map((m) => m.displayName);
}

export interface PendingStop {
  item: TripPlaceItem;
  /** Local date of the first arrival, never after the trip. */
  date: string;
}

/**
 * Stops somebody has reached that have no money written against them yet. The
 * amount is the one thing the app cannot know, so these wait in «Chi tiêu»
 * instead of being saved as an expense of nothing.
 */
export function stopsWithoutExpense(
  items: readonly TripPlaceItem[],
  visits: readonly TripVisit[],
  mine: ReadonlySet<string>,
  checkins: Checkins,
  expenses: readonly TripExpense[],
  dayDates: readonly string[]
): PendingStop[] {
  const lastDay = dayDates[dayDates.length - 1];
  /** Ticked off once back home: it happened on the day it was planned for. */
  const dateOf = (item: TripPlaceItem, at: number) => {
    const day = localIso(new Date(at));
    if (lastDay === undefined || day <= lastDay) return day;
    return dayDates[(item.dayNumber ?? 0) - 1] ?? lastDay;
  };
  const paid = new Set(expenses.map((e) => e.tripPlaceId));
  const firstArrival = new Map<string, number>();
  for (const v of visits) {
    if (v.skipped) continue;
    firstArrival.set(
      v.tripPlaceId,
      Math.min(v.createdAt, firstArrival.get(v.tripPlaceId) ?? Infinity)
    );
  }
  return items
    .filter((i) => i.status === 'planned' && !i.noExpense && !paid.has(i.id))
    .flatMap((item) => {
      const at =
        firstArrival.get(item.id) ??
        (mine.has(item.id) ? checkins.find((c) => c.placeId === item.placeId)?.createdAt : undefined);
      return at === undefined ? [] : [{ item, at }];
    })
    .sort((a, b) => b.at - a.at)
    .map(({ item, at }) => ({ item, date: dateOf(item, at) }));
}

/**
 * Stops a trip-mate has reached and this person has not answered for: neither
 * «Đã đến» nor «Mình không đi». Latest first, since that is where the group is.
 */
export function missedStops(
  items: readonly TripPlaceItem[],
  visits: readonly TripVisit[],
  members: readonly TripMember[],
  mine: ReadonlySet<string>,
  myUserId: string | null
): { item: TripPlaceItem; names: string[] }[] {
  const answered = new Set(visits.filter((v) => v.userId === myUserId).map((v) => v.tripPlaceId));
  const latest = (id: string) =>
    Math.max(...visits.filter((v) => v.tripPlaceId === id && !v.skipped).map((v) => v.createdAt));
  return items
    .filter((i) => i.status === 'planned' && !mine.has(i.id) && !answered.has(i.id))
    .map((item) => ({ item, names: othersAt(item.id, visits, members, myUserId) }))
    .filter((m) => m.names.length > 0)
    .sort((a, b) => latest(b.item.id) - latest(a.item.id));
}

/** "An", "An và Bình", "An và 3 người khác". */
export function joinNames(names: readonly string[]): string {
  if (names.length <= 2) return names.join(' và ');
  return `${names[0]} và ${names.length - 1} người khác`;
}
