import { IDBFactory } from 'fake-indexeddb';
import * as db from '@/db/database';
import type { FoodNote, NoteImage } from '@/types';

/** Gives each test a brand-new in-memory IndexedDB. */
export async function resetDb(): Promise<void> {
  await db.closeForTests();
  globalThis.indexedDB = new IDBFactory();
  await db.init();
}

export function makeNote(overrides: Partial<FoodNote> = {}): FoodNote {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    mapsUrl: null,
    placeName: 'Quán test',
    categoryId: 'cat-quan-coc',
    locationAlbumId: 'loc-chua-phan-loai',
    status: 'not_visited',
    personalNote: '',
    revisitScore: null,
    images: [],
    mealTimes: [],
    tags: [],
    isPublic: false,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

export function makeNoteImage(noteId: string, overrides: Partial<NoteImage> = {}): NoteImage {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    noteId,
    syncStatus: 'local_pending',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

export function makeImageFile(name = 'mon-an.jpg'): File {
  return new File([new Uint8Array([1, 2, 3, 4])], name, { type: 'image/jpeg' });
}
