import { getAuthContext } from './supabase';
import type { Trip } from '@/types';

/**
 * Explicit trips (cloud-only). A trip is a date-bounded plan whose `placeIds`
 * are curated from the "Muốn đi" wishlist. Tables + RLS ship in supabase-trips.sql.
 */

interface TripRow {
  id: string;
  name: string;
  destination_id: string | null;
  start_date: string;
  end_date: string;
  created_at: number;
  updated_at: number;
}

interface TripInput {
  name: string;
  destinationId: string | null;
  startDate: string;
  endDate: string;
}

export async function getMyTrips(): Promise<Trip[]> {
  const ctx = await getAuthContext();
  if (!ctx) return [];
  const [{ data: trips, error: e1 }, { data: links, error: e2 }] = await Promise.all([
    ctx.client
      .from('trips')
      .select('id,name,destination_id,start_date,end_date,created_at,updated_at')
      .eq('user_id', ctx.userId)
      .order('start_date', { ascending: false }),
    ctx.client.from('trip_places').select('trip_id,place_id'),
  ]);
  if (e1) throw new Error(e1.message);
  if (e2) throw new Error(e2.message);

  const placesByTrip = new Map<string, string[]>();
  for (const link of (links ?? []) as { trip_id: string; place_id: string }[]) {
    const list = placesByTrip.get(link.trip_id) ?? [];
    list.push(link.place_id);
    placesByTrip.set(link.trip_id, list);
  }
  return ((trips ?? []) as TripRow[]).map((row) => ({
    id: row.id,
    name: row.name ?? '',
    destinationId: row.destination_id,
    startDate: row.start_date,
    endDate: row.end_date,
    placeIds: placesByTrip.get(row.id) ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

/** Creates a trip (metadata only — places are added later from the wishlist). */
export async function createTrip(input: TripInput): Promise<string> {
  const ctx = await getAuthContext();
  if (!ctx) throw new Error('Cần đăng nhập để tạo chuyến.');
  const now = Date.now();
  const { data, error } = await ctx.client
    .from('trips')
    .insert({
      user_id: ctx.userId,
      name: input.name,
      destination_id: input.destinationId,
      start_date: input.startDate,
      end_date: input.endDate,
      created_at: now,
      updated_at: now,
    })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  return (data as { id: string }).id;
}

export async function updateTrip(tripId: string, input: TripInput): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) throw new Error('Cần đăng nhập để sửa chuyến.');
  const { error } = await ctx.client
    .from('trips')
    .update({
      name: input.name,
      destination_id: input.destinationId,
      start_date: input.startDate,
      end_date: input.endDate,
      updated_at: Date.now(),
    })
    .match({ id: tripId, user_id: ctx.userId });
  if (error) throw new Error(error.message);
}

/** Adds a single wishlist place to a trip (idempotent). */
export async function addPlaceToTrip(tripId: string, placeId: string): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) throw new Error('Cần đăng nhập.');
  const { error } = await ctx.client
    .from('trip_places')
    .upsert({ trip_id: tripId, place_id: placeId }, { onConflict: 'trip_id,place_id', ignoreDuplicates: true });
  if (error) throw new Error(error.message);
}

export async function removePlaceFromTrip(tripId: string, placeId: string): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) return;
  const { error } = await ctx.client
    .from('trip_places')
    .delete()
    .match({ trip_id: tripId, place_id: placeId });
  if (error) throw new Error(error.message);
}

export async function deleteTrip(tripId: string): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) return;
  const { error } = await ctx.client
    .from('trips')
    .delete()
    .match({ id: tripId, user_id: ctx.userId });
  if (error) throw new Error(error.message);
}
