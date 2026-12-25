import { getAuthContext } from '@/services/supabase';

/**
 * Who has reached which stop of a trip. Separate from `checkins`, which is one
 * person's visit to a place at any time: this one says it was on this trip, and
 * trip-mates can read it even when the place itself is private.
 *
 * Table and RLS ship in 26-trip-visits.sql.
 */
export interface TripVisit {
  tripPlaceId: string;
  userId: string;
  /** They said they are not going there, so nobody should remind them. */
  skipped: boolean;
  createdAt: number;
}

const listeners = new Set<() => void>();

/** Called after this device records or clears a visit, whichever screen did it. */
export function onTripVisitsChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function announce(): void {
  for (const listener of [...listeners]) listener();
}

export async function getTripVisits(tripId: string): Promise<TripVisit[]> {
  const ctx = await getAuthContext();
  if (!ctx) return [];
  const { data, error } = await ctx.client
    .from('trip_visits')
    .select('trip_place_id,user_id,skipped,created_at,trip_places!inner(trip_id)')
    .eq('trip_places.trip_id', tripId);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    tripPlaceId: row.trip_place_id as string,
    userId: row.user_id as string,
    skipped: row.skipped as boolean,
    createdAt: row.created_at as number,
  }));
}

async function record(tripPlaceId: string, skipped: boolean): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) throw new Error('Cần đăng nhập để check-in.');
  const { error } = await ctx.client.from('trip_visits').upsert(
    { trip_place_id: tripPlaceId, user_id: ctx.userId, skipped, created_at: Date.now() },
    { onConflict: 'trip_place_id,user_id' }
  );
  if (error) throw new Error(error.message);
  announce();
}

export const markArrived = (tripPlaceId: string) => record(tripPlaceId, false);
export const markSkipped = (tripPlaceId: string) => record(tripPlaceId, true);

export async function clearVisit(tripPlaceId: string): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) throw new Error('Cần đăng nhập.');
  const { error } = await ctx.client
    .from('trip_visits')
    .delete()
    .match({ trip_place_id: tripPlaceId, user_id: ctx.userId });
  if (error) throw new Error(error.message);
  announce();
}
