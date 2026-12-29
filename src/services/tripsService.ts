import { getAuthContext } from './supabase';
import { withOfflineCopy } from './offlineCopy';
import type { Trip, TripMode } from '@/types';

/**
 * Explicit trips (cloud-only). A trip is a date-bounded plan: its `placeIds` are
 * curated from the "Muốn đi" wishlist, its members share expenses and notes.
 * Tables + RLS ship in 11-trips.sql and 12-trip-hub.sql.
 *
 * Reads return every trip the signed-in user can see — their own and the ones
 * they were invited to — because RLS, not a `user_id` filter, decides that.
 */

const COLUMNS =
  'id,user_id,name,destination_id,start_date,end_date,mode,slots,budget,notes,lessons,share_code,is_shared,created_at,updated_at';

interface TripRow {
  id: string;
  user_id: string;
  name: string;
  destination_id: string | null;
  start_date: string;
  end_date: string;
  mode: string;
  slots: string[] | null;
  budget: number | null;
  notes: string | null;
  lessons: string | null;
  share_code: string | null;
  is_shared: boolean;
  created_at: number;
  updated_at: number;
}

export interface TripInput {
  name: string;
  destinationId: string | null;
  startDate: string;
  endDate: string;
  mode: TripMode;
  /** The trip's day slots, in order. Omit to keep the app's standard four. */
  slots?: string[];
  budget: number | null;
  notes?: string;
}

function toTrip(row: TripRow, placeIds: string[]): Trip {
  return {
    id: row.id,
    name: row.name ?? '',
    destinationId: row.destination_id,
    startDate: row.start_date,
    endDate: row.end_date,
    placeIds,
    mode: row.mode === 'free' ? 'free' : 'planned',
    slots: Array.isArray(row.slots) ? row.slots : [],
    budget: row.budget ?? null,
    notes: row.notes ?? '',
    lessons: row.lessons ?? '',
    shareCode: row.share_code,
    isShared: row.is_shared ?? false,
    ownerId: row.user_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Rejects a range the DB would reject anyway, with wording a person can act on. */
function assertValidInput(input: TripInput): void {
  if (!input.startDate || !input.endDate) throw new Error('Chọn ngày đi và ngày về.');
  if (input.endDate < input.startDate) throw new Error('Ngày về phải sau ngày đi.');
  if (input.budget !== null && input.budget < 0) throw new Error('Ngân sách không hợp lệ.');
}

export async function getMyTrips(): Promise<Trip[]> {
  const ctx = await getAuthContext();
  if (!ctx) return [];
  return withOfflineCopy(ctx.userId, 'trips', async () => {
    const [{ data: trips, error: e1 }, { data: links, error: e2 }] = await Promise.all([
      ctx.client.from('trips').select(COLUMNS).order('start_date', { ascending: false }),
      // Only agreed items count as "the trip's places"; inbox suggestions don't.
      ctx.client.from('trip_places').select('trip_id,place_id').eq('status', 'planned'),
    ]);
    if (e1) throw new Error(e1.message);
    if (e2) throw new Error(e2.message);

    const placesByTrip = new Map<string, string[]>();
    for (const link of (links ?? []) as { trip_id: string; place_id: string | null }[]) {
      if (!link.place_id) continue; // a pasted suggestion with no saved place yet
      const list = placesByTrip.get(link.trip_id) ?? [];
      list.push(link.place_id);
      placesByTrip.set(link.trip_id, list);
    }
    return ((trips ?? []) as TripRow[]).map((row) => toTrip(row, placesByTrip.get(row.id) ?? []));
  });
}

/** One trip by id, or null when it doesn't exist or isn't visible to this user. */
export async function getTrip(tripId: string): Promise<Trip | null> {
  const ctx = await getAuthContext();
  if (!ctx) return null;
  const [{ data: trip, error: e1 }, { data: links, error: e2 }] = await Promise.all([
    ctx.client.from('trips').select(COLUMNS).eq('id', tripId).maybeSingle(),
    ctx.client
      .from('trip_places')
      .select('place_id')
      .eq('trip_id', tripId)
      .eq('status', 'planned'),
  ]);
  if (e1) throw new Error(e1.message);
  if (e2) throw new Error(e2.message);
  if (!trip) return null;
  const placeIds = ((links ?? []) as { place_id: string | null }[])
    .map((l) => l.place_id)
    .filter((id): id is string => id !== null);
  return toTrip(trip as TripRow, placeIds);
}

/**
 * Creates a trip and its owner member row — a trip always has at least one
 * member, otherwise expenses would have nobody to charge.
 */
export async function createTrip(input: TripInput, ownerName: string): Promise<string> {
  const ctx = await getAuthContext();
  if (!ctx) throw new Error('Cần đăng nhập để tạo chuyến.');
  assertValidInput(input);
  const now = Date.now();
  const { data, error } = await ctx.client
    .from('trips')
    .insert({
      user_id: ctx.userId,
      name: input.name,
      destination_id: input.destinationId,
      start_date: input.startDate,
      end_date: input.endDate,
      mode: input.mode,
      slots: input.slots ?? [],
      budget: input.budget,
      notes: input.notes ?? '',
      created_at: now,
      updated_at: now,
    })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  const tripId = (data as { id: string }).id;

  const { error: memberError } = await ctx.client.from('trip_members').insert({
    trip_id: tripId,
    user_id: ctx.userId,
    display_name: ownerName.trim() || 'Tôi',
    role: 'owner',
    created_at: now,
  });
  // The trip exists either way; surface the failure so the caller can retry
  // adding members rather than leaving a trip nobody can be charged in.
  if (memberError) throw new Error(memberError.message);
  return tripId;
}

export async function updateTrip(tripId: string, input: TripInput): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) throw new Error('Cần đăng nhập để sửa chuyến.');
  assertValidInput(input);
  const { error } = await ctx.client
    .from('trips')
    .update({
      name: input.name,
      destination_id: input.destinationId,
      start_date: input.startDate,
      end_date: input.endDate,
      mode: input.mode,
      ...(input.slots === undefined ? {} : { slots: input.slots }),
      budget: input.budget,
      ...(input.notes === undefined ? {} : { notes: input.notes }),
      updated_at: Date.now(),
    })
    .eq('id', tripId);
  if (error) throw new Error(error.message);
}

/** Saves one shared text on its own, without touching the rest of the trip. */
export async function updateTripText(
  tripId: string,
  text: { notes: string } | { lessons: string }
): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) throw new Error('Cần đăng nhập.');
  const { error } = await ctx.client
    .from('trips')
    .update({ ...text, updated_at: Date.now() })
    .eq('id', tripId);
  if (error) throw new Error(error.message);
}

/**
 * Adds a place straight to a trip's itinerary, skipping the shared inbox.
 *
 * NO CALLERS as of 2026-12-22, and new code should not add one: every other
 * door into a trip goes through the inbox so the group votes first, and this
 * one also stamps `travel_category: 'other'`, which badges a café as "Khác".
 * Kept only because a trip created before that change may still hold rows it
 * wrote. Use `tripPlacesService.addTripPlace` instead.
 */
export async function addPlaceToTrip(tripId: string, placeId: string): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) throw new Error('Cần đăng nhập.');
  const { error } = await ctx.client
    .from('trip_places')
    .insert({
      trip_id: tripId,
      place_id: placeId,
      status: 'planned',
      travel_category: 'other',
      added_by: ctx.userId,
      created_at: Date.now(),
    });
  // A place may legitimately appear twice on a board (same café, two days), so
  // there is no conflict target to upsert against any more.
  if (error) throw new Error(error.message);
}

export async function removePlaceFromTrip(tripId: string, placeId: string): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) return;
  const { error } = await ctx.client
    .from('trip_places')
    .delete()
    .match({ trip_id: tripId, place_id: placeId, status: 'planned' });
  if (error) throw new Error(error.message);
}

/** Owner-only at the DB level (RLS); members just get no rows deleted. */
export async function deleteTrip(tripId: string): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) return;
  const { error } = await ctx.client
    .from('trips')
    .delete()
    .match({ id: tripId, user_id: ctx.userId });
  if (error) throw new Error(error.message);
}
