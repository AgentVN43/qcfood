import { loadOrCopy, savedCopy, withOfflineCopy } from './offlineCopy';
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

/** When the signed-in user came, or null when they have not checked in. */
export async function getMyVisitDate(placeId: string): Promise<number | null> {
  const ctx = await getAuthContext();
  if (!ctx) return null;
  return loadOrCopy(
    async () => {
      const { data, error } = await ctx.client
        .from('checkins')
        .select('created_at')
        .eq('place_id', placeId)
        .eq('user_id', ctx.userId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return (data?.created_at as number | undefined) ?? null;
    },
    async () => {
      const mine = await savedCopy<MyCheckin[]>(ctx.userId, 'checkins');
      return mine && (mine.find((c) => c.placeId === placeId)?.createdAt ?? null);
    }
  );
}

export interface MyCheckin {
  placeId: string;
  createdAt: number;
}

/** The signed-in user's check-ins, oldest first (chronological trip route). */
export async function getMyCheckins(): Promise<MyCheckin[]> {
  const ctx = await getAuthContext();
  if (!ctx) return [];
  return withOfflineCopy(ctx.userId, 'checkins', async () => {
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
  });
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

/** Moves the visit to another day, or records one that never had a date. */
export async function setMyVisitDate(placeId: string, visitedAt: number): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) throw new Error('Cần đăng nhập để lưu ngày ghé.');
  const { error } = await ctx.client
    .from('checkins')
    .upsert(
      { user_id: ctx.userId, place_id: placeId, created_at: visitedAt },
      { onConflict: 'user_id,place_id' }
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
