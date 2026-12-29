import { withOfflineCopy } from '@/services/offlineCopy';
import { getAuthContext } from '@/services/supabase';

/**
 * Each person's own link to their photos of a trip. The photos stay in their
 * album app, which decides who may open them; trip-mates cannot read the link.
 *
 * Table and RLS ship in 28-trip-summary-albums.sql.
 */
export async function getMyAlbum(tripId: string): Promise<string | null> {
  const ctx = await getAuthContext();
  if (!ctx) return null;
  return withOfflineCopy(ctx.userId, `album:${tripId}`, async () => {
    const { data, error } = await ctx.client
      .from('trip_albums')
      .select('url')
      .match({ trip_id: tripId, user_id: ctx.userId })
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data?.url as string | undefined) ?? null;
  });
}

/** Null takes the link away. */
export async function saveMyAlbum(tripId: string, url: string | null): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) throw new Error('Cần đăng nhập.');
  const mine = { trip_id: tripId, user_id: ctx.userId };
  const table = ctx.client.from('trip_albums');
  const { error } = url
    ? await table.upsert({ ...mine, url, updated_at: Date.now() }, { onConflict: 'trip_id,user_id' })
    : await table.delete().match(mine);
  if (error) throw new Error(error.message);
}
