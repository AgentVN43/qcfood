import { getAuthContext } from '@/services/supabase';
import { uploadImage } from '@/services/imageUpload';
import type { UploadedImage } from '@/types';

export type Feeling = 'revisit' | 'ok' | 'avoid';

export interface TripMemory {
  id: string;
  tripId: string;
  tripPlaceId: string | null;
  placeId: string | null;
  image: UploadedImage;
  takenAt: number | null;
  lat: number | null;
  lng: number | null;
  feeling: Feeling | null;
  note: string;
  createdBy: string;
  createdAt: number;
}

interface MemoryRow {
  id: string;
  trip_id: string;
  trip_place_id: string | null;
  place_id: string | null;
  image: UploadedImage;
  taken_at: number | null;
  lat: number | null;
  lng: number | null;
  feeling: string | null;
  note: string | null;
  created_by: string;
  created_at: number;
}

const COLUMNS =
  'id,trip_id,trip_place_id,place_id,image,taken_at,lat,lng,feeling,note,created_by,created_at';

const FEELINGS: readonly Feeling[] = ['revisit', 'ok', 'avoid'];

function toMemory(row: MemoryRow): TripMemory {
  return {
    id: row.id,
    tripId: row.trip_id,
    tripPlaceId: row.trip_place_id,
    placeId: row.place_id,
    image: row.image,
    takenAt: row.taken_at,
    lat: row.lat,
    lng: row.lng,
    feeling: FEELINGS.includes(row.feeling as Feeling) ? (row.feeling as Feeling) : null,
    note: row.note ?? '',
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

export async function getTripMemories(tripId: string): Promise<TripMemory[]> {
  const ctx = await getAuthContext();
  if (!ctx) return [];
  const { data, error } = await ctx.client
    .from('trip_memories')
    .select(COLUMNS)
    .eq('trip_id', tripId)
    .order('taken_at', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return ((data ?? []) as MemoryRow[]).map(toMemory);
}

export interface NewMemory {
  tripId: string;
  file: File;
  takenAt?: number | null;
  lat?: number | null;
  lng?: number | null;
  tripPlaceId?: string | null;
  placeId?: string | null;
  feeling?: Feeling | null;
  note?: string;
}

/**
 * Uploads one photo to ImageKit, then records it. The upload comes first on
 * purpose: a row pointing at an image that never arrived would show as a broken
 * tile forever, while a failed upload simply leaves nothing behind.
 */
export async function addMemory(input: NewMemory): Promise<TripMemory | null> {
  const ctx = await getAuthContext();
  if (!ctx) return null;

  const uploaded = await uploadImage({
    id: crypto.randomUUID(),
    // ImageKit groups by "note"; a trip's memories get their own folder.
    noteId: `trip-${input.tripId}`,
    file: input.file,
    fileName: input.file.name || 'memory.jpg',
    mimeType: input.file.type || 'image/jpeg',
    size: input.file.size,
    createdAt: Date.now(),
  });

  const { data, error } = await ctx.client
    .from('trip_memories')
    .insert({
      trip_id: input.tripId,
      trip_place_id: input.tripPlaceId ?? null,
      place_id: input.placeId ?? null,
      image: uploaded,
      taken_at: input.takenAt ?? null,
      lat: input.lat ?? null,
      lng: input.lng ?? null,
      feeling: input.feeling ?? null,
      note: input.note?.trim() ?? '',
      created_by: ctx.userId,
      created_at: Date.now(),
    })
    .select(COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  return toMemory(data as MemoryRow);
}

/** Author-only at the DB level; a trip-mate's update simply matches no row. */
export async function updateMemory(
  memoryId: string,
  patch: { feeling?: Feeling | null; note?: string; tripPlaceId?: string | null }
): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) return;
  const payload: Record<string, unknown> = {};
  if (patch.feeling !== undefined) payload['feeling'] = patch.feeling;
  if (patch.note !== undefined) payload['note'] = patch.note.trim();
  if (patch.tripPlaceId !== undefined) payload['trip_place_id'] = patch.tripPlaceId;
  if (Object.keys(payload).length === 0) return;
  const { error } = await ctx.client.from('trip_memories').update(payload).eq('id', memoryId);
  if (error) throw new Error(error.message);
}

export async function removeMemory(memoryId: string): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) return;
  const { error } = await ctx.client.from('trip_memories').delete().eq('id', memoryId);
  if (error) throw new Error(error.message);
}
