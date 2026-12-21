import { slotIndex, slotsOf, type DaySlot } from '@/lib/dayRhythms';
import type { Trip, TripPlaceItem } from '@/types';

export type TripPhase = 'ongoing' | 'upcoming' | 'past';

export interface RankedTrip {
  trip: Trip;
  phase: TripPhase;
}

/**
 * Which part of its life a trip is in, from ISO dates only. Comparing the
 * strings avoids a Date round-trip, which is what makes "today" wrong in the
 * hour either side of midnight in some time zones.
 */
export function tripPhase(trip: Trip, today: string): TripPhase {
  if (trip.startDate <= today && today <= trip.endDate) return 'ongoing';
  return trip.startDate > today ? 'upcoming' : 'past';
}

const PHASE_ORDER: Record<TripPhase, number> = { ongoing: 0, upcoming: 1, past: 2 };

/**
 * Trips in the order a picker should offer them: the one being travelled, then
 * the nearest one coming up, then the past, most recent first. Someone adding a
 * place almost always means one of the first two.
 */
export function rankTripsForPicker(trips: Trip[], today: string): RankedTrip[] {
  return trips
    .map((trip) => ({ trip, phase: tripPhase(trip, today) }))
    .sort((a, b) => {
      if (a.phase !== b.phase) return PHASE_ORDER[a.phase] - PHASE_ORDER[b.phase];
      // Upcoming: soonest first. Past: latest first. Ongoing: by start, stable.
      return a.phase === 'past'
        ? b.trip.startDate.localeCompare(a.trip.startDate)
        : a.trip.startDate.localeCompare(b.trip.startDate) ||
            a.trip.id.localeCompare(b.trip.id);
    });
}

/**
 * The trip worth putting on the home screen: the one happening now, else the
 * next one coming up. Nothing when every trip is over — a finished trip does
 * not belong at the top of the screen.
 */
export function currentTrip(trips: Trip[], today: string): RankedTrip | null {
  const ranked = rankTripsForPicker(trips, today);
  const first = ranked[0];
  if (!first || first.phase === 'past') return null;
  return first;
}

/** Day 1, day 2… of a trip, or null when today falls outside it. */
export function dayNumberOn(trip: Trip, today: string): number | null {
  if (today < trip.startDate || today > trip.endDate) return null;
  const start = Date.parse(`${trip.startDate}T00:00:00Z`);
  const now = Date.parse(`${today}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(now)) return null;
  return Math.floor((now - start) / 86_400_000) + 1;
}

/** How long until a trip starts, in whole days; 0 means it starts today. */
export function daysUntil(trip: Trip, today: string): number {
  const start = Date.parse(`${trip.startDate}T00:00:00Z`);
  const now = Date.parse(`${today}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(now)) return 0;
  return Math.max(0, Math.round((start - now) / 86_400_000));
}

/**
 * The stops planned for one day, in the order that day runs. `slots` is the
 * trip's own rhythm; left out, the standard four are assumed.
 */
export function stopsOnDay(
  items: TripPlaceItem[],
  dayNumber: number | null,
  slots?: readonly DaySlot[]
): TripPlaceItem[] {
  if (dayNumber === null) return [];
  const order = slots ?? slotsOf(null);
  return items
    .filter((item) => item.status === 'planned' && item.dayNumber === dayNumber)
    .sort(
      (a, b) =>
        slotIndex(a.timeSlot, order) - slotIndex(b.timeSlot, order) || a.sortOrder - b.sortOrder
    );
}
