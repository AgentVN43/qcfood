import { getAuthContext } from './supabase';

/** Lightweight "I've been here" signal. Online + signed in only. */

export async function getCheckinCount(placeId: string): Promise<number> {
  const ctx = await getAuthContext();
  if (!ctx) return 0;
  const { count, error } = await ctx.client
    .from('checkins')
    .select('*', { count: 'exact', head: true })
    .eq('place_id', placeId);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function isCheckedIn(placeId: string): Promise<boolean> {
  const ctx = await getAuthContext();
  if (!ctx) return false;
  const { data, error } = await ctx.client
    .from('checkins')
    .select('place_id')
    .eq('place_id', placeId)
    .eq('user_id', ctx.userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return Boolean(data);
}

export interface MyCheckin {
  placeId: string;
  createdAt: number;
}

/** The signed-in user's check-ins, oldest first (chronological trip route). */
export async function getMyCheckins(): Promise<MyCheckin[]> {
  const ctx = await getAuthContext();
  if (!ctx) return [];
  const { data, error } = await ctx.client
    .from('checkins')
    .select('place_id,created_at')
    .eq('user_id', ctx.userId)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({
    placeId: r.place_id as string,
    createdAt: r.created_at as number,
  }));
}

export async function checkIn(placeId: string): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) throw new Error('Cần đăng nhập để check-in.');
  const { error } = await ctx.client
    .from('checkins')
    .upsert(
      { user_id: ctx.userId, place_id: placeId, created_at: Date.now() },
      { onConflict: 'user_id,place_id', ignoreDuplicates: true }
    );
  if (error) throw new Error(error.message);
}

export async function unCheckIn(placeId: string): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) return;
  const { error } = await ctx.client
    .from('checkins')
    .delete()
    .match({ user_id: ctx.userId, place_id: placeId });
  if (error) throw new Error(error.message);
}
