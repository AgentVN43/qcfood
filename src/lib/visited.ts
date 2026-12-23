import type { FoodNote } from '@/types';

export interface Visit {
  place: FoodNote;
  /** When the visit was recorded. Null when only the place's own «Đã đến»
   *  switch says so, because that switch never stored a date. */
  visitedAt: number | null;
}

/** The «Đã đến» switch in the form of whoever added the place, who is simply
 *  its first visitor. Same meaning as a check-in, kept in another column. */
export function isMarkedVisitedBy(place: FoodNote, userId: string | null): boolean {
  return userId !== null && place.ownerId === userId && place.status === 'visited';
}

/**
 * Everywhere this person has been, latest first.
 *
 * "Đã đến" was recorded in two places that never met: a check-in, and the
 * switch on a place you added. Each screen read one of them, so a place could be
 * visited on one screen and not on the next. Every screen asks here instead.
 */
export function visitsOf(
  places: readonly FoodNote[],
  checkins: readonly { placeId: string; createdAt: number }[],
  userId: string | null
): Visit[] {
  const dates = new Map(checkins.map((c) => [c.placeId, c.createdAt]));
  return places
    .filter((p) => dates.has(p.id) || isMarkedVisitedBy(p, userId))
    .map((place) => ({ place, visitedAt: dates.get(place.id) ?? null }))
    .sort((a, b) => (b.visitedAt ?? 0) - (a.visitedAt ?? 0));
}
