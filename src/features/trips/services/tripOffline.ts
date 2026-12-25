import {
  deleteTripSnapshot,
  getTripSnapshot,
  pruneTripSnapshots,
  saveTripSnapshot,
  TRIP_CACHE_FRESH_MS,
} from '@/db/database';
import type { Settlement } from '@/features/expenses/services/settlementsService';
import type { TripVisit } from './tripVisitsService';
import type { TripSnapshot } from '@/db/schema';
import type { FoodNote, LocationAlbum, Trip, TripExpense, TripMember, TripPlaceItem } from '@/types';

/** The parts of a trip that can be read with no network. */
export interface TripBundle {
  trip: Trip;
  members: TripMember[];
  items: TripPlaceItem[];
  expenses: TripExpense[];
  settlements: Settlement[];
  visits: TripVisit[];
  places: FoodNote[];
  destinations: LocationAlbum[];
}

/** A bundle plus when it was taken; `savedAt` is 0 for live data. */
export interface CachedBundle extends TripBundle {
  savedAt: number;
}

export { TRIP_CACHE_FRESH_MS };

/** True when a snapshot is old enough that the UI should say so. */
export function isStale(savedAt: number, now: number = Date.now()): boolean {
  if (!Number.isFinite(savedAt) || savedAt <= 0) return true;
  // A clock that jumped backwards shouldn't make a fresh snapshot look ancient.
  if (savedAt > now) return false;
  return now - savedAt > TRIP_CACHE_FRESH_MS;
}

/** Human wording for how old the cached copy is. */
export function cacheAgeLabel(savedAt: number, now: number = Date.now()): string {
  const ms = Math.max(0, now - savedAt);
  const minutes = Math.round(ms / 60000);
  if (minutes < 1) return 'vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  return `${Math.round(hours / 24)} ngày trước`;
}

/** Stores one trip for offline reading. Failures are ignored: it is a cache. */
export async function cacheTrip(tripId: string, bundle: TripBundle): Promise<void> {
  try {
    await saveTripSnapshot({
      tripId,
      savedAt: Date.now(),
      trip: bundle.trip,
      members: bundle.members,
      items: bundle.items,
      expenses: bundle.expenses,
      settlements: bundle.settlements,
      visits: bundle.visits,
      places: bundle.places,
      destinations: bundle.destinations,
    });
    await pruneTripSnapshots();
  } catch {
    // Private mode, no quota, storage denied — the app still works online.
  }
}

/** Reads a cached trip back, or null when there is none or it is unreadable. */
export async function readCachedTrip(tripId: string): Promise<CachedBundle | null> {
  try {
    const snapshot = await getTripSnapshot(tripId);
    if (!snapshot) return null;
    return fromSnapshot(snapshot);
  } catch {
    return null;
  }
}

/** Turns a stored snapshot back into typed data, guarding against an old shape. */
export function fromSnapshot(snapshot: TripSnapshot): CachedBundle | null {
  if (!snapshot.trip || typeof snapshot.trip !== 'object') return null;
  const list = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);
  return {
    savedAt: typeof snapshot.savedAt === 'number' ? snapshot.savedAt : 0,
    trip: snapshot.trip as Trip,
    members: list<TripMember>(snapshot.members),
    items: list<TripPlaceItem>(snapshot.items),
    expenses: list<TripExpense>(snapshot.expenses),
    settlements: list<Settlement>(snapshot.settlements),
    visits: list<TripVisit>(snapshot.visits),
    places: list<FoodNote>(snapshot.places),
    destinations: list<LocationAlbum>(snapshot.destinations),
  };
}

export { deleteTripSnapshot as forgetCachedTrip };
