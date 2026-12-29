import type { SupabaseClient } from '@supabase/supabase-js';
import type { NoteImage, RatingSummary, Review, RevisitScore } from '@/types';
import { getSupabase } from './supabase';
import { currentSession } from './session';
import { uploadImage } from './imageUpload';

/** Reviews live only in Supabase (online-first, multi-user). */

interface Ctx {
  client: SupabaseClient;
  userId: string;
}

async function activeCtx(): Promise<Ctx | null> {
  const client = getSupabase();
  if (!client) return null;
  const userId = (await currentSession(client))?.user?.id;
  return userId ? { client, userId } : null;
}

interface ReviewRow {
  id: string;
  place_id: string;
  reviewer_id: string;
  comment: string;
  rating: number | null;
  images: NoteImage[];
  created_at: number;
  updated_at: number;
}

function rowToReview(row: ReviewRow, name: string): Review {
  return {
    id: row.id,
    placeId: row.place_id,
    reviewerId: row.reviewer_id,
    reviewerName: name,
    comment: row.comment ?? '',
    rating: (row.rating as RevisitScore | null) ?? null,
    images: Array.isArray(row.images) ? row.images : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function getReviewsByPlace(placeId: string): Promise<Review[]> {
  const ctx = await activeCtx();
  if (!ctx) return [];
  const { data, error } = await ctx.client
    .from('reviews')
    .select('*')
    .eq('place_id', placeId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as ReviewRow[];

  // Resolve reviewer display names (no FK embed available; one extra query).
  const ids = [...new Set(rows.map((r) => r.reviewer_id))];
  const names = new Map<string, string>();
  if (ids.length > 0) {
    const { data: profs } = await ctx.client
      .from('profiles')
      .select('id,display_name')
      .in('id', ids);
    for (const p of profs ?? []) {
      names.set(p.id as string, ((p.display_name as string | null) ?? 'Người dùng') || 'Người dùng');
    }
  }
  return rows.map((r) => rowToReview(r, names.get(r.reviewer_id) ?? 'Người dùng'));
}

/**
 * Community rating summary (avg + count) for many places in one query.
 * Keyed by place id; places with no rated reviews are absent. Empty in local mode.
 */
export async function getRatingSummaries(
  placeIds: string[]
): Promise<Record<string, RatingSummary>> {
  const ctx = await activeCtx();
  if (!ctx || placeIds.length === 0) return {};
  // The ids travel in the URL, which a whole directory of them would overflow.
  const chunks: string[][] = [];
  for (let i = 0; i < placeIds.length; i += 100) chunks.push(placeIds.slice(i, i + 100));
  const answers = await Promise.all(
    chunks.map((ids) =>
      ctx.client
        .from('reviews')
        .select('place_id,rating')
        .in('place_id', ids)
        .not('rating', 'is', null)
    )
  );
  const error = answers.find((a) => a.error)?.error;
  if (error) throw new Error(error.message);
  const data = answers.flatMap((a) => a.data ?? []);
  const acc: Record<string, { sum: number; count: number }> = {};
  for (const row of data as { place_id: string; rating: number }[]) {
    const entry = (acc[row.place_id] ??= { sum: 0, count: 0 });
    entry.sum += row.rating;
    entry.count += 1;
  }
  const summaries: Record<string, RatingSummary> = {};
  for (const [pid, { sum, count }] of Object.entries(acc)) {
    summaries[pid] = { avg: Math.round(sum / count), count };
  }
  return summaries;
}

/** What these people said about these places, a review without a score included. */
export async function getRatingsBy(
  placeIds: string[],
  reviewerIds: string[]
): Promise<{ placeId: string; reviewerId: string; rating: number | null }[]> {
  const ctx = await activeCtx();
  if (!ctx || placeIds.length === 0 || reviewerIds.length === 0) return [];
  const { data, error } = await ctx.client
    .from('reviews')
    .select('place_id,reviewer_id,rating')
    .in('place_id', placeIds)
    .in('reviewer_id', reviewerIds);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({
    placeId: r.place_id as string,
    reviewerId: r.reviewer_id as string,
    rating: r.rating as number | null,
  }));
}

export async function getMyReview(placeId: string): Promise<Review | undefined> {
  const ctx = await activeCtx();
  if (!ctx) return undefined;
  const { data, error } = await ctx.client
    .from('reviews')
    .select('*')
    .eq('place_id', placeId)
    .eq('reviewer_id', ctx.userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? rowToReview(data as ReviewRow, 'Bạn') : undefined;
}

/** Uploads review photos to ImageKit and returns uploaded NoteImage entries. */
export async function uploadReviewImages(placeId: string, files: File[]): Promise<NoteImage[]> {
  const now = Date.now();
  const result: NoteImage[] = [];
  for (const file of files) {
    const uploaded = await uploadImage({
      id: crypto.randomUUID(),
      noteId: placeId,
      file,
      fileName: file.name || `review-${now}.jpg`,
      mimeType: file.type || 'image/jpeg',
      size: file.size,
      createdAt: now,
    });
    result.push({
      id: crypto.randomUUID(),
      noteId: placeId,
      syncStatus: 'uploaded',
      uploaded,
      createdAt: now,
      updatedAt: now,
    });
  }
  return result;
}

export async function saveReview(input: {
  placeId: string;
  rating: RevisitScore | null;
  comment: string;
  images: NoteImage[];
}): Promise<void> {
  const ctx = await activeCtx();
  if (!ctx) throw new Error('Cần đăng nhập để đánh giá.');
  const now = Date.now();
  const { error } = await ctx.client.from('reviews').upsert(
    {
      place_id: input.placeId,
      reviewer_id: ctx.userId,
      comment: input.comment,
      rating: input.rating,
      images: input.images.filter((i) => i.syncStatus === 'uploaded'),
      created_at: now,
      updated_at: now,
    },
    { onConflict: 'place_id,reviewer_id' }
  );
  if (error) throw new Error(error.message);

  // Reviewing implies a visit → ensure a check-in exists (best-effort).
  try {
    await ctx.client
      .from('checkins')
      .upsert(
        { user_id: ctx.userId, place_id: input.placeId, created_at: now },
        { onConflict: 'user_id,place_id', ignoreDuplicates: true }
      );
  } catch {
    // Non-fatal: the review is saved regardless.
  }
}

export async function deleteMyReview(placeId: string): Promise<void> {
  const ctx = await activeCtx();
  if (!ctx) return;
  const { error } = await ctx.client
    .from('reviews')
    .delete()
    .match({ place_id: placeId, reviewer_id: ctx.userId });
  if (error) throw new Error(error.message);
}
