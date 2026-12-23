import { getAuthContext, getSupabase } from '@/services/supabase';

/**
 * Invite links: whoever opens one and signs in becomes a member of the real
 * trip. Not the share link, which only shows a copy. See 23-trip-invites.sql.
 */
export interface TripInvite {
  code: string;
  expiresAt: string;
}

export interface InvitePreview {
  name: string;
  startDate: string;
  endDate: string;
  destinationName: string | null;
  destinationImage: string | null;
  ownerName: string | null;
  /** Only when the person looking is on the trip already. */
  tripId: string | null;
}

interface RpcError {
  code?: string;
  message: string;
}

function fail(error: RpcError): never {
  if (error.code === 'PGRST202') throw new Error('Máy chủ chưa bật link mời (thiếu migration 23).');
  throw new Error(error.message);
}

export const inviteUrl = (code: string) => `${window.location.origin}/invite/${code}`;

/** The trip's current link, or a new one when it has none left. */
export async function createInvite(tripId: string): Promise<TripInvite> {
  const ctx = await getAuthContext();
  if (!ctx) throw new Error('Cần đăng nhập.');
  const { data, error } = await ctx.client.rpc('create_trip_invite', { p_trip: tripId });
  if (error) fail(error);
  return data as TripInvite;
}

export async function revokeInvite(tripId: string): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) throw new Error('Cần đăng nhập.');
  const { error } = await ctx.client.rpc('revoke_trip_invite', { p_trip: tripId });
  if (error) fail(error);
}

/** Works signed out. Null: no such link, expired, or cancelled. */
export async function getInvite(code: string): Promise<InvitePreview | null> {
  const client = getSupabase();
  if (!client) return null;
  const { data, error } = await client.rpc('get_trip_invite', { p_code: code });
  if (error) fail(error);
  return (data as InvitePreview | null) ?? null;
}

/** Joins and returns the trip's id. Joining twice is harmless. */
export async function joinTrip(code: string): Promise<string> {
  const ctx = await getAuthContext();
  if (!ctx) throw new Error('Cần đăng nhập để tham gia chuyến.');
  const { data, error } = await ctx.client.rpc('join_trip', { p_code: code });
  if (error) fail(error);
  return data as string;
}
