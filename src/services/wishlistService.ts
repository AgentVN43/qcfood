import { withOfflineCopy } from './offlineCopy';
import { getAuthContext } from './supabase';

/**
 * Per-user saved places: «Muốn đi» before a visit, «Muốn quay lại» after one.
 * The `wishlist` table + RLS ship in 10-wishlist.sql.
 *
 * There used to be a second list, a heart («Yêu thích», table `favorites`),
 * that nobody could tell apart from this one. The heart is gone. Its rows are
 * still read here, so what people saved that way is not lost; nothing writes to
 * that table any more, and un-saving clears both.
 */

export async function getMyWishlistIds(): Promise<Set<string>> {
  const ctx = await getAuthContext();
  if (!ctx) return new Set();
  const ids = await withOfflineCopy(ctx.userId, 'wishlist', async () => {
    const [wanted, hearted] = await Promise.all([
      ctx.client.from('wishlist').select('place_id').eq('user_id', ctx.userId),
      ctx.client.from('favorites').select('place_id').eq('user_id', ctx.userId),
    ]);
    const error = wanted.error ?? hearted.error;
    if (error) throw new Error(error.message);
    return [...(wanted.data ?? []), ...(hearted.data ?? [])].map((r) => r.place_id as string);
  });
  return new Set(ids);
}

export async function isWanted(placeId: string): Promise<boolean> {
  return (await getMyWishlistIds()).has(placeId);
}

export async function addToWishlist(placeId: string): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) throw new Error('Cần đăng nhập để lưu vào "Muốn đi".');
  const { error } = await ctx.client
    .from('wishlist')
    .upsert(
      { user_id: ctx.userId, place_id: placeId, created_at: Date.now() },
      { onConflict: 'user_id,place_id', ignoreDuplicates: true }
    );
  if (error) throw new Error(error.message);
}

export async function removeFromWishlist(placeId: string): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) return;
  const row = { user_id: ctx.userId, place_id: placeId };
  const results = await Promise.all([
    ctx.client.from('wishlist').delete().match(row),
    ctx.client.from('favorites').delete().match(row),
  ]);
  const error = results.find((r) => r.error)?.error;
  if (error) throw new Error(error.message);
}
