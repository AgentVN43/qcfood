import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Each person's private note on a place. The `place_notes` table ships in
 * 22-place-notes.sql, and only the writer can read a row. Screens never call
 * this: `placesService` lays the note over the place as `personalNote`.
 */

export interface NoteCtx {
  client: SupabaseClient;
  userId: string;
}

const isMissingTable = (error: { code?: string }) =>
  error.code === 'PGRST205' || error.code === '42P01';

/** Place id → my note. Null when the table is not there yet, which is not the
 *  same as having written nothing. */
export async function readNotes(
  { client, userId }: NoteCtx,
  placeId?: string
): Promise<Map<string, string> | null> {
  const mine = client.from('place_notes').select('place_id,note').eq('user_id', userId);
  const { data, error } = await (placeId ? mine.eq('place_id', placeId) : mine);
  if (error) {
    if (isMissingTable(error)) return null;
    throw new Error(error.message);
  }
  return new Map((data ?? []).map((r) => [r.place_id as string, r.note as string]));
}

/** Writes my notes; an empty one is deleted. */
export async function writeNotes(
  { client, userId }: NoteCtx,
  notes: readonly { placeId: string; note: string }[]
): Promise<void> {
  const kept = notes.filter((n) => n.note.trim());
  const cleared = notes.filter((n) => !n.note.trim()).map((n) => n.placeId);
  if (kept.length > 0) {
    const { error } = await client.from('place_notes').upsert(
      kept.map(({ placeId, note }) => ({
        place_id: placeId,
        user_id: userId,
        note: note.trim(),
        updated_at: Date.now(),
      })),
      { onConflict: 'place_id,user_id' }
    );
    if (error) {
      throw new Error(
        isMissingTable(error) ? 'Ghi chú riêng chưa được bật trên máy chủ.' : error.message
      );
    }
  }
  if (cleared.length > 0) {
    const { error } = await client
      .from('place_notes')
      .delete()
      .eq('user_id', userId)
      .in('place_id', cleared);
    if (error && !isMissingTable(error)) throw new Error(error.message);
  }
}
