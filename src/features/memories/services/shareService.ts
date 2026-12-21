import { getAuthContext, getSupabase } from '@/services/supabase';
import type { TimeSlot } from '@/types';

/** The itinerary as an anonymous visitor sees it — no money, no user ids. */
export interface SharedStop {
  dayNumber: number | null;
  timeSlot: TimeSlot | null;
  category: string;
  name: string;
  note: string;
  lat: number | null;
  lng: number | null;
  mapsUrl: string | null;
}

export interface SharedTrip {
  name: string;
  startDate: string;
  endDate: string;
  mode: string;
  /** The trip's day slots, so the public page labels its rows the same way. */
  slots?: string[] | null;
  destinationName: string | null;
  destinationImage: string | null;
  memberNames: string[];
  stops: SharedStop[];
}

/**
 * Turns sharing on (returns the new code) or off (returns null). Owner-only,
 * enforced in the RPC as well as by RLS. Switching it back on mints a fresh
 * code, so a link already passed around stops working.
 */
export async function setTripSharing(tripId: string, shared: boolean): Promise<string | null> {
  const ctx = await getAuthContext();
  if (!ctx) return null;
  const { data, error } = await ctx.client.rpc('set_trip_sharing', {
    p_trip: tripId,
    p_shared: shared,
  });
  if (error) throw new Error(error.message);
  return (data as string | null) ?? null;
}

/** Reads a shared trip without signing in. Null = no such link, or sharing off. */
export async function getSharedTrip(code: string): Promise<SharedTrip | null> {
  const client = getSupabase();
  if (!client) return null;
  const { data, error } = await client.rpc('get_shared_trip', { p_code: code });
  if (error) throw new Error(error.message);
  if (!data) return null;
  const raw = data as Partial<SharedTrip>;
  return {
    name: raw.name ?? '',
    startDate: raw.startDate ?? '',
    endDate: raw.endDate ?? '',
    mode: raw.mode ?? 'planned',
    destinationName: raw.destinationName ?? null,
    destinationImage: raw.destinationImage ?? null,
    memberNames: Array.isArray(raw.memberNames) ? raw.memberNames : [],
    stops: Array.isArray(raw.stops) ? raw.stops : [],
  };
}

/** Copies a shared itinerary into the signed-in user's own trips. */
export async function cloneSharedTrip(
  code: string,
  startDate: string,
  ownerName: string
): Promise<string | null> {
  const ctx = await getAuthContext();
  if (!ctx) throw new Error('Cần đăng nhập để sao chép chuyến.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) throw new Error('Ngày bắt đầu không hợp lệ.');
  const { data, error } = await ctx.client.rpc('clone_shared_trip', {
    p_code: code,
    p_start: startDate,
    p_owner_name: ownerName,
  });
  if (error) throw new Error(error.message);
  return (data as string | null) ?? null;
}

/** The link to hand out. Built from the current origin, not a hardcoded host. */
export function shareUrl(code: string): string {
  return `${window.location.origin}/t/${code}`;
}
