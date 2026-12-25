import type { SupabaseClient } from '@supabase/supabase-js';
import type { Category, FoodNote, LocationAlbum, NoteImage, Tag, VisitStatus } from '@/types';
import * as db from '@/db/database';
import { inDirectory } from '@/lib/placeAccess';
import { readNotes, writeNotes } from './placeNotesService';
import { getSupabase } from './supabase';
import { currentSession } from './session';
import { loadOrCopy, savedCopy, withOfflineCopy } from './offlineCopy';

/**
 * Data access for places/categories/locations with two modes:
 * - Supabase mode (configured + signed in): cloud is the source of truth,
 *   IndexedDB is mirrored as an offline READ cache.
 * - Local mode (no Supabase / signed out): IndexedDB only, same as before.
 */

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

// ---- Row <-> domain mapping ----

interface PlaceRow {
  id: string;
  owner_id: string;
  maps_url: string | null;
  place_name: string;
  category_id: string;
  destination_id: string;
  status: VisitStatus;
  /** Emptied by migration 22; read only until that has run. */
  personal_note?: string;
  revisit_score: number | null;
  images: NoteImage[];
  is_public: boolean;
  meal_times: string[];
  tags: string[];
  lat: number | null;
  lng: number | null;
  created_at: number;
  updated_at: number;
}

// Domain keeps the name `locationAlbumId`; it maps to the global `destination_id`.
function rowToNote(row: PlaceRow): FoodNote {
  return {
    id: row.id,
    ownerId: row.owner_id,
    mapsUrl: row.maps_url,
    placeName: row.place_name,
    categoryId: row.category_id,
    locationAlbumId: row.destination_id,
    status: row.status,
    personalNote: row.personal_note ?? '',
    revisitScore: (row.revisit_score as FoodNote['revisitScore']) ?? null,
    images: Array.isArray(row.images) ? row.images : [],
    mealTimes: Array.isArray(row.meal_times) ? row.meal_times : [],
    tags: Array.isArray(row.tags) ? row.tags : [],
    isPublic: row.is_public,
    lat: row.lat ?? null,
    lng: row.lng ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function noteToRow(note: FoodNote, userId: string): PlaceRow {
  return {
    id: note.id,
    owner_id: userId,
    maps_url: note.mapsUrl,
    place_name: note.placeName,
    category_id: note.categoryId,
    destination_id: note.locationAlbumId,
    status: note.status,
    revisit_score: note.revisitScore,
    // Only uploaded images belong in the cloud row.
    images: note.images.filter((img) => img.syncStatus === 'uploaded'),
    is_public: note.isPublic,
    meal_times: note.mealTimes ?? [],
    tags: note.tags ?? [],
    lat: note.lat ?? null,
    lng: note.lng ?? null,
    created_at: note.createdAt,
    updated_at: note.updatedAt,
  };
}

// ---- Categories (global, staff-managed) ----

export async function getCategories(): Promise<Category[]> {
  const ctx = await activeCtx();
  if (!ctx) return db.getAllCategories();
  return withOfflineCopy(ctx.userId, 'categories', async () => {
    const { data, error } = await ctx.client
      .from('categories')
      .select('id,name,created_at,updated_at,sort_order')
      .order('sort_order', { ascending: true });
    if (error) throw new Error(error.message);
    const categories = (data ?? []).map((r) => ({
      id: r.id as string,
      name: r.name as string,
      createdAt: (r.created_at as number) ?? 0,
      updatedAt: (r.updated_at as number) ?? 0,
    }));
    for (const category of categories) await db.saveCategory(category);
    return categories;
  });
}

/** Staff-only (RLS-enforced). Writes the global categories table. */
export async function saveCategory(category: Category): Promise<void> {
  await db.saveCategory(category);
  const ctx = await activeCtx();
  if (!ctx) return;
  const { error } = await ctx.client.from('categories').upsert({
    id: category.id,
    name: category.name,
    created_at: category.createdAt,
    updated_at: category.updatedAt,
  });
  if (error) throw new Error(error.message);
}

export async function deleteCategory(
  id: string
): Promise<{ ok: true } | { ok: false; reason: 'in_use' }> {
  const result = await db.deleteCategory(id);
  if (!result.ok) return result;
  const ctx = await activeCtx();
  if (ctx) {
    const { error } = await ctx.client.from('categories').delete().match({ id });
    if (error) throw new Error(error.message);
  }
  return result;
}

// ---- Tags = "loại món" (global, staff-managed, flat since migration 18) ----

export async function getTags(): Promise<Tag[]> {
  const ctx = await activeCtx();
  if (!ctx) return [];
  return withOfflineCopy(ctx.userId, 'tags', async () => {
    const { data, error } = await ctx.client
      .from('tags')
      .select('id,name,created_at,updated_at')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => ({
      id: r.id as string,
      name: r.name as string,
      createdAt: (r.created_at as number) ?? 0,
      updatedAt: (r.updated_at as number) ?? 0,
    }));
  });
}

/** Staff-only (RLS-enforced). */
export async function saveTag(tag: Tag): Promise<void> {
  const ctx = await activeCtx();
  if (!ctx) return;
  const { error } = await ctx.client.from('tags').upsert({
    id: tag.id,
    // category_id is left alone: migration 18 made it nullable and unused, and
    // writing it would re-create the nesting this axis exists to be free of.
    name: tag.name,
    created_at: tag.createdAt,
    updated_at: tag.updatedAt,
  });
  if (error) throw new Error(error.message);
}

/**
 * Staff-only. Refuses while any place still carries the tag: `places.tags` is a
 * plain text[] with no foreign key, so deleting a tag in use would leave dead
 * ids in those arrays — the place keeps a dish nobody can see or filter by.
 */
export async function deleteTag(
  id: string
): Promise<{ ok: true } | { ok: false; reason: 'in_use' }> {
  const ctx = await activeCtx();
  if (!ctx) return { ok: true };
  const { count, error: countError } = await ctx.client
    .from('places')
    .select('id', { count: 'exact', head: true })
    .contains('tags', [id]);
  if (countError) throw new Error(countError.message);
  if ((count ?? 0) > 0) return { ok: false, reason: 'in_use' };
  const { error } = await ctx.client.from('tags').delete().match({ id });
  if (error) throw new Error(error.message);
  return { ok: true };
}

// ---- Destinations (global, staff-managed; domain name kept as LocationAlbum) ----

interface DestinationRow {
  id: string;
  name: string;
  image_url?: string | null;
  is_active?: boolean;
  sort_order?: number;
  created_at?: number;
  updated_at?: number;
}

export async function getLocationAlbums(): Promise<LocationAlbum[]> {
  const ctx = await activeCtx();
  if (!ctx) return db.getAllLocationAlbums();
  return withOfflineCopy(ctx.userId, 'destinations', async () => {
    const { data, error } = await ctx.client
      .from('destinations')
      .select('id,name,image_url,is_active,sort_order,created_at,updated_at')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });
    if (error) throw new Error(error.message);
    const locations = ((data ?? []) as DestinationRow[]).map(
      (row) =>
        ({
          id: row.id,
          name: row.name,
          ...(row.image_url ? { imageUrl: row.image_url } : {}),
          createdAt: (row.created_at as number) ?? 0,
          updatedAt: (row.updated_at as number) ?? 0,
        }) satisfies LocationAlbum
    );
    for (const location of locations) await db.saveLocationAlbum(location);
    return locations;
  });
}

/** Staff-only (RLS-enforced). Writes the global destinations table. */
export async function saveLocationAlbum(location: LocationAlbum): Promise<void> {
  await db.saveLocationAlbum(location);
  const ctx = await activeCtx();
  if (!ctx) return;
  const { error } = await ctx.client.from('destinations').upsert({
    id: location.id,
    name: location.name,
    image_url: location.imageUrl ?? null,
    // sort_order is staff-curated in the DB only — never overwrite it from here.
    created_at: location.createdAt,
    updated_at: location.updatedAt,
  });
  if (error) throw new Error(error.message);
}

export async function deleteLocationAlbum(
  id: string
): Promise<{ ok: true } | { ok: false; reason: 'in_use' }> {
  const result = await db.deleteLocationAlbum(id);
  if (!result.ok) return result;
  const ctx = await activeCtx();
  if (ctx) {
    const { error } = await ctx.client.from('destinations').delete().match({ id });
    if (error) throw new Error(error.message);
  }
  return result;
}

// ---- Places (notes) ----

export async function getMyNotes(): Promise<FoodNote[]> {
  const ctx = await activeCtx();
  if (!ctx) return db.getAllNotes();
  return withOfflineCopy(ctx.userId, 'mine', async () => {
    const { data, error } = await ctx.client
      .from('places')
      .select('*')
      .eq('owner_id', ctx.userId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    const mine = await readNotes(ctx);
    const notes = ((data ?? []) as PlaceRow[]).map((row) => withMyNote(rowToNote(row), mine, ctx.userId));
    for (const note of notes) await db.saveNote(note);
    return notes;
  });
}

/**
 * The directory: public places from everyone plus the user's own. RLS also lets
 * through a trip-mate's private place; that belongs to the trip, not in Khám phá,
 * so it is asked for separately (`getPlacesSharedInTrips`). In local mode this
 * falls back to the local notebook.
 */
export async function getVisiblePlaces(): Promise<FoodNote[]> {
  const ctx = await activeCtx();
  if (!ctx) return db.getAllNotes();
  return withOfflineCopy(ctx.userId, 'places', async () => {
    const [{ data, error }, mine] = await Promise.all([
      ctx.client
        .from('places')
        .select('*')
        .or(`is_public.eq.true,owner_id.eq.${ctx.userId}`)
        .order('created_at', { ascending: false }),
      readNotes(ctx),
    ]);
    if (error) throw new Error(error.message);
    return ((data ?? []) as PlaceRow[]).map((row) => withMyNote(rowToNote(row), mine, ctx.userId));
  });
}

/**
 * Private places trip-mates brought into a trip shared with this person. Which
 * ones those are is RLS's decision (27-private-places-in-trips.sql).
 */
export async function getPlacesSharedInTrips(): Promise<FoodNote[]> {
  const ctx = await activeCtx();
  if (!ctx) return [];
  const [{ data, error }, mine] = await Promise.all([
    ctx.client.from('places').select('*').eq('is_public', false).neq('owner_id', ctx.userId),
    readNotes(ctx),
  ]);
  if (error) throw new Error(error.message);
  return ((data ?? []) as PlaceRow[]).map((row) => withMyNote(rowToNote(row), mine, ctx.userId));
}

export async function getNote(id: string): Promise<FoodNote | undefined> {
  const ctx = await activeCtx();
  if (!ctx) return db.getNote(id);
  return loadOrCopy(
    async () => {
      const [{ data, error }, mine] = await Promise.all([
        ctx.client.from('places').select('*').eq('id', id).maybeSingle(),
        readNotes(ctx, id),
      ]);
      if (error) throw new Error(error.message);
      if (!data) {
        // Not on the server for this person. Only their own unsent one may show.
        const kept = await db.getNote(id);
        return kept && inDirectory(kept, ctx.userId) ? kept : undefined;
      }
      const note = withMyNote(rowToNote(data as PlaceRow), mine, ctx.userId);
      // A trip-mate's private place is theirs to take back: keep no copy.
      if (inDirectory(note, ctx.userId)) await db.saveNote(note);
      return note;
    },
    async () => {
      const listed = (await savedCopy<FoodNote[]>(ctx.userId, 'places'))?.find((p) => p.id === id);
      if (listed) return listed;
      // Opened before without the list. That store is shared by whoever uses this
      // device, so only what this person could see online comes out of it.
      const opened = await db.getNote(id);
      return opened && inDirectory(opened, ctx.userId)
        ? withMyNote(opened, null, ctx.userId)
        : undefined;
    }
  );
}

/**
 * A place is shared; the note on it is the reader's own, whoever added the
 * place. Until migration 22 has run there is only the adder's, on the row.
 */
function withMyNote(place: FoodNote, mine: Map<string, string> | null, userId: string): FoodNote {
  if (mine) return { ...place, personalNote: mine.get(place.id) ?? '' };
  return place.ownerId === userId ? place : { ...place, personalNote: '' };
}

/** Saves the reader's own note on any place they can see. Returns the place with it. */
export async function saveMyNote(place: FoodNote, note: string): Promise<FoodNote> {
  const updated = { ...place, personalNote: note.trim() };
  const ctx = await activeCtx();
  if (ctx) await writeNotes(ctx, [{ placeId: place.id, note }]);
  await db.saveNote(updated);
  return updated;
}

/**
 * Persists a place locally (cache) and, in Supabase mode, to the cloud.
 *
 * On a place someone else added (an admin fixing it) only what everyone shares
 * is sent. A full row would claim the place for the admin.
 */
export async function pushNote(note: FoodNote): Promise<void> {
  await db.saveNote(note);
  const ctx = await activeCtx();
  if (!ctx) return;
  const row = noteToRow(note, ctx.userId);
  if (!note.ownerId || note.ownerId === ctx.userId) {
    const { error } = await ctx.client.from('places').upsert(row);
    if (error) throw new Error(error.message);
    await writeNotes(ctx, [{ placeId: note.id, note: note.personalNote }]);
    return;
  }
  const { data, error } = await ctx.client
    .from('places')
    .update({
      maps_url: row.maps_url,
      place_name: row.place_name,
      category_id: row.category_id,
      destination_id: row.destination_id,
      images: row.images,
      meal_times: row.meal_times,
      tags: row.tags,
      lat: row.lat,
      lng: row.lng,
      updated_at: row.updated_at,
    })
    .eq('id', note.id)
    .select('id');
  if (error) throw new Error(error.message);
  // RLS refuses by matching no rows, not by raising an error.
  if (!data?.length) throw new Error('Bạn không có quyền sửa địa điểm này.');
}

export async function deleteNote(id: string): Promise<void> {
  const ctx = await activeCtx();
  if (ctx) {
    const { data, error } = await ctx.client.from('places').delete().eq('id', id).select('id');
    if (error) throw new Error(error.message);
    if (!data?.length) {
      // Either it never reached the cloud, or RLS refused by matching no rows.
      const { data: still, error: readError } = await ctx.client
        .from('places')
        .select('id')
        .eq('id', id)
        .maybeSingle();
      if (readError) throw new Error(readError.message);
      if (still) throw new Error('Bạn không có quyền xoá địa điểm này.');
    }
  }
  await db.deleteNote(id);
}

// ---- One-time migration of existing local data ----

function migrationKey(userId: string): string {
  return `places-migrated:${userId}`;
}

/**
 * On first login, pushes the device's existing local NOTES to Supabase.
 * Categories and provinces are global reference data (not migrated).
 * Idempotent per user via a localStorage flag.
 */
export async function migrateLocalDataOnce(): Promise<void> {
  const ctx = await activeCtx();
  if (!ctx) return;
  const key = migrationKey(ctx.userId);
  if (localStorage.getItem(key) === '1') return;

  const notes = await db.getAllNotes();
  if (notes.length > 0) {
    const { error } = await ctx.client
      .from('places')
      .upsert(notes.map((n) => noteToRow({ ...n, ownerId: ctx.userId }, ctx.userId)));
    if (error) throw new Error(error.message);
    await writeNotes(
      ctx,
      notes.filter((n) => n.personalNote.trim()).map((n) => ({ placeId: n.id, note: n.personalNote }))
    );
  }

  localStorage.setItem(key, '1');
}
