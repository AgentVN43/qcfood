import { workerEndpoint } from '@/services/mapsResolve';
import { getAuthContext } from '@/services/supabase';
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

/** Photos this person uploaded back when the trip took uploads; RLS returns no
 *  one else's. */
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

/**
 * Removes a photo for good. Only the Worker may delete the file, and it takes
 * the row with it. False when copies already on the CDN could not be cleared:
 * they go by themselves, but an old address may open for a while longer.
 */
export async function removeMemory(memoryId: string): Promise<boolean> {
  const endpoint = workerEndpoint('/delete-memory');
  const ctx = await getAuthContext();
  const token = (await ctx?.client.auth.getSession())?.data.session?.access_token;
  if (!endpoint || !token) throw new Error('Cần đăng nhập để xoá ảnh.');

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ memoryId }),
  }).catch(() => null);
  if (!res) throw new Error('Không có mạng nên chưa xoá được ảnh. Thử lại nhé.');
  const body = (await res.json().catch(() => null)) as {
    purged?: boolean;
    error?: { code: string; message: string };
  } | null;
  if (body?.error?.code === 'not_found') {
    throw new Error('Máy chủ ảnh chưa được cập nhật nên chưa xoá được.');
  }
  if (!res.ok) throw new Error(body?.error?.message ?? 'Không xoá được ảnh. Thử lại nhé.');
  return body?.purged === true;
}
