import { getAuthContext } from './supabase';

/** Per-user favourites. The `favorites` table + RLS ship in supabase-setup.sql. */

export async function getMyFavoriteIds(): Promise<Set<string>> {
  const ctx = await getAuthContext();
  if (!ctx) return new Set();
  const { data, error } = await ctx.client
    .from('favorites')
    .select('place_id')
    .eq('user_id', ctx.userId);
  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((r) => r.place_id as string));
}

export async function isFavorite(placeId: string): Promise<boolean> {
  const ctx = await getAuthContext();
  if (!ctx) return false;
  const { data, error } = await ctx.client
    .from('favorites')
    .select('place_id')
    .eq('user_id', ctx.userId)
    .eq('place_id', placeId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return Boolean(data);
}

export async function favorite(placeId: string): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) throw new Error('Cần đăng nhập để lưu yêu thích.');
  const { error } = await ctx.client
    .from('favorites')
    .upsert(
      { user_id: ctx.userId, place_id: placeId, created_at: Date.now() },
      { onConflict: 'user_id,place_id', ignoreDuplicates: true }
    );
  if (error) throw new Error(error.message);
}

export async function unfavorite(placeId: string): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) return;
  const { error } = await ctx.client
    .from('favorites')
    .delete()
    .match({ user_id: ctx.userId, place_id: placeId });
  if (error) throw new Error(error.message);
}
