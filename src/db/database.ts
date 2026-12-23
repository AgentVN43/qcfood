import { openDB, type IDBPDatabase } from 'idb';
import { clearCopies } from './readCache';
import type {
  Category,
  FoodNote,
  LocalImage,
  LocationAlbum,
  SyncedStoreName,
  Tombstone,
  VisitStatus,
} from '@/types';
import {
  DB_NAME,
  DB_VERSION,
  DEFAULT_CATEGORIES,
  DEFAULT_LOCATION_ALBUMS,
  type FoodNotebookDB,
  type TripSnapshot,
} from './schema';

let dbPromise: Promise<IDBPDatabase<FoodNotebookDB>> | null = null;

function open(): Promise<IDBPDatabase<FoodNotebookDB>> {
  if (!dbPromise) {
    dbPromise = openDB<FoodNotebookDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          const notes = db.createObjectStore('notes', { keyPath: 'id' });
          notes.createIndex('by-status', 'status');
          notes.createIndex('by-categoryId', 'categoryId');
          notes.createIndex('by-locationAlbumId', 'locationAlbumId');
          notes.createIndex('by-createdAt', 'createdAt');

          const categories = db.createObjectStore('categories', { keyPath: 'id' });
          categories.createIndex('by-name', 'name');

          const locations = db.createObjectStore('location_albums', { keyPath: 'id' });
          locations.createIndex('by-name', 'name');

          const localImages = db.createObjectStore('local_images', { keyPath: 'id' });
          localImages.createIndex('by-noteId', 'noteId');
        }
        if (oldVersion < 2) {
          db.createObjectStore('tombstones', { keyPath: 'key' });
        }
        if (oldVersion < 3) {
          db.createObjectStore('trip_cache', { keyPath: 'tripId' });
        }
      },
    });
  }
  return dbPromise;
}

export async function init(): Promise<void> {
  const db = await open();
  const tx = db.transaction(['categories', 'location_albums'], 'readwrite');
  if ((await tx.objectStore('categories').count()) === 0) {
    for (const category of DEFAULT_CATEGORIES) {
      await tx.objectStore('categories').put(category);
    }
  }
  if ((await tx.objectStore('location_albums').count()) === 0) {
    for (const location of DEFAULT_LOCATION_ALBUMS) {
      await tx.objectStore('location_albums').put(location);
    }
  }
  await tx.done;
}

// ---- Notes ----

export async function saveNote(input: FoodNote): Promise<void> {
  const db = await open();
  await db.put('notes', input);
}

export async function getNote(id: string): Promise<FoodNote | undefined> {
  const db = await open();
  return db.get('notes', id);
}

export async function getAllNotes(): Promise<FoodNote[]> {
  const db = await open();
  return db.getAll('notes');
}

export async function getNotesByStatus(status: VisitStatus): Promise<FoodNote[]> {
  const db = await open();
  return db.getAllFromIndex('notes', 'by-status', status);
}

export async function updateNote(id: string, updates: Partial<FoodNote>): Promise<void> {
  const db = await open();
  const existing = await db.get('notes', id);
  if (!existing) {
    throw new Error(`Note not found: ${id}`);
  }
  await db.put('notes', { ...existing, ...updates, id, updatedAt: Date.now() });
}

export async function deleteNote(id: string): Promise<void> {
  const db = await open();
  const tx = db.transaction(['notes', 'local_images', 'tombstones'], 'readwrite');
  await tx.objectStore('notes').delete(id);
  await tx.objectStore('tombstones').put(makeTombstone('notes', id));
  const localImages = tx.objectStore('local_images');
  let cursor = await localImages.index('by-noteId').openCursor(id);
  while (cursor) {
    await cursor.delete();
    cursor = await cursor.continue();
  }
  await tx.done;
}

// ---- Categories ----

export async function saveCategory(category: Category): Promise<void> {
  const db = await open();
  await db.put('categories', category);
}

export async function getAllCategories(): Promise<Category[]> {
  const db = await open();
  return db.getAll('categories');
}

export async function deleteCategory(
  id: string
): Promise<{ ok: true } | { ok: false; reason: 'in_use' }> {
  const db = await open();
  const used = await db.countFromIndex('notes', 'by-categoryId', id);
  if (used > 0) {
    return { ok: false, reason: 'in_use' };
  }
  await db.delete('categories', id);
  await db.put('tombstones', makeTombstone('categories', id));
  return { ok: true };
}

// ---- Location albums ----

export async function saveLocationAlbum(location: LocationAlbum): Promise<void> {
  const db = await open();
  await db.put('location_albums', location);
}

export async function getAllLocationAlbums(): Promise<LocationAlbum[]> {
  const db = await open();
  return db.getAll('location_albums');
}

export async function deleteLocationAlbum(
  id: string
): Promise<{ ok: true } | { ok: false; reason: 'in_use' }> {
  const db = await open();
  const used = await db.countFromIndex('notes', 'by-locationAlbumId', id);
  if (used > 0) {
    return { ok: false, reason: 'in_use' };
  }
  await db.delete('location_albums', id);
  await db.put('tombstones', makeTombstone('location_albums', id));
  return { ok: true };
}

// ---- Local images ----

export async function saveLocalImage(image: LocalImage): Promise<void> {
  const db = await open();
  await db.put('local_images', image);
}

export async function getLocalImage(id: string): Promise<LocalImage | undefined> {
  const db = await open();
  return db.get('local_images', id);
}

export async function getLocalImagesByNoteId(noteId: string): Promise<LocalImage[]> {
  const db = await open();
  return db.getAllFromIndex('local_images', 'by-noteId', noteId);
}

export async function deleteLocalImage(id: string): Promise<void> {
  const db = await open();
  await db.delete('local_images', id);
}

// ---- Tombstones (cloud sync) ----

export function makeTombstone(store: SyncedStoreName, id: string): Tombstone {
  return { key: `${store}:${id}`, store, id, deletedAt: Date.now() };
}

export async function getAllTombstones(): Promise<Tombstone[]> {
  const db = await open();
  return db.getAll('tombstones');
}

export async function deleteTombstone(store: SyncedStoreName, id: string): Promise<void> {
  const db = await open();
  await db.delete('tombstones', `${store}:${id}`);
}

// ---- Maintenance ----

export async function clearAllLocalData(): Promise<void> {
  const db = await open();
  const tx = db.transaction(
    ['notes', 'categories', 'location_albums', 'local_images', 'tombstones', 'trip_cache'],
    'readwrite'
  );
  await tx.objectStore('notes').clear();
  await tx.objectStore('categories').clear();
  await tx.objectStore('location_albums').clear();
  await tx.objectStore('local_images').clear();
  // Clearing local data is local-only: no tombstones, cloud data is untouched
  // and will resurrect on the next sync.
  await tx.objectStore('tombstones').clear();
  // Offline trip snapshots are a cache: clearing local data must take them too,
  // otherwise "xoá dữ liệu" leaves someone else's trip readable on the device.
  await tx.objectStore('trip_cache').clear();
  await tx.done;
  await clearCopies();
  // Restore seeded defaults so the app stays usable.
  await init();
}

/** Test helper: close and forget the cached connection. */
export async function closeForTests(): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise;
    db.close();
    dbPromise = null;
  }
}

// ---------------------------------------------------------------------------
// Trip cache (offline reading)
// ---------------------------------------------------------------------------

/** How long a snapshot is shown without an apology, in ms. */
export const TRIP_CACHE_FRESH_MS = 24 * 60 * 60 * 1000;

export async function saveTripSnapshot(snapshot: TripSnapshot): Promise<void> {
  const db = await open();
  await db.put('trip_cache', snapshot);
}

export async function getTripSnapshot(tripId: string): Promise<TripSnapshot | undefined> {
  const db = await open();
  return db.get('trip_cache', tripId);
}

export async function deleteTripSnapshot(tripId: string): Promise<void> {
  const db = await open();
  await db.delete('trip_cache', tripId);
}

/**
 * Drops snapshots the user is unlikely to want back, newest `keep` kept. Called
 * after a save so a year of trips doesn't sit in storage forever.
 */
export async function pruneTripSnapshots(keep = 5): Promise<void> {
  const db = await open();
  const all = await db.getAll('trip_cache');
  const stale = all.sort((a, b) => b.savedAt - a.savedAt).slice(keep);
  for (const snapshot of stale) await db.delete('trip_cache', snapshot.tripId);
}
