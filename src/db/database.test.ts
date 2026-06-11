import { beforeEach, describe, expect, it } from 'vitest';
import * as db from './database';
import { DEFAULT_CATEGORIES, DEFAULT_LOCATION_ALBUMS } from './schema';
import { makeNote, resetDb } from '@/test/helpers';
import type { LocalImage } from '@/types';

function makeLocalImage(noteId: string): LocalImage {
  return {
    id: crypto.randomUUID(),
    noteId,
    file: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }),
    fileName: 'a.jpg',
    mimeType: 'image/jpeg',
    size: 3,
    createdAt: Date.now(),
  };
}

beforeEach(async () => {
  await resetDb();
});

describe('init seeding', () => {
  it('seeds default categories and locations', async () => {
    const categories = await db.getAllCategories();
    const locations = await db.getAllLocationAlbums();
    expect(categories.map((c) => c.name).sort()).toEqual(
      DEFAULT_CATEGORIES.map((c) => c.name).sort()
    );
    expect(locations.map((l) => l.name).sort()).toEqual(
      DEFAULT_LOCATION_ALBUMS.map((l) => l.name).sort()
    );
  });

  it('does not duplicate seeds on repeated init', async () => {
    await db.init();
    await db.init();
    expect(await db.getAllCategories()).toHaveLength(DEFAULT_CATEGORIES.length);
  });
});

describe('note CRUD', () => {
  it('saves and reads a note', async () => {
    const note = makeNote();
    await db.saveNote(note);
    expect(await db.getNote(note.id)).toEqual(note);
  });

  it('lists notes and filters by status', async () => {
    await db.saveNote(makeNote({ status: 'not_visited' }));
    await db.saveNote(makeNote({ status: 'visited', revisitScore: 70 }));
    expect(await db.getAllNotes()).toHaveLength(2);
    expect(await db.getNotesByStatus('visited')).toHaveLength(1);
    expect(await db.getNotesByStatus('not_visited')).toHaveLength(1);
  });

  it('updates a note and bumps updatedAt', async () => {
    const note = makeNote({ updatedAt: 1 });
    await db.saveNote(note);
    await db.updateNote(note.id, { placeName: 'Đổi tên' });
    const updated = await db.getNote(note.id);
    expect(updated?.placeName).toBe('Đổi tên');
    expect(updated?.updatedAt).toBeGreaterThan(1);
  });

  it('throws when updating a missing note', async () => {
    await expect(db.updateNote('missing', { placeName: 'x' })).rejects.toThrow();
  });

  it('deletes a note together with its local image blobs', async () => {
    const note = makeNote();
    await db.saveNote(note);
    const image = makeLocalImage(note.id);
    await db.saveLocalImage(image);
    const otherNote = makeNote();
    await db.saveNote(otherNote);
    const otherImage = makeLocalImage(otherNote.id);
    await db.saveLocalImage(otherImage);

    await db.deleteNote(note.id);

    expect(await db.getNote(note.id)).toBeUndefined();
    expect(await db.getLocalImagesByNoteId(note.id)).toHaveLength(0);
    expect(await db.getLocalImagesByNoteId(otherNote.id)).toHaveLength(1);
  });
});

describe('category/location delete blocking', () => {
  it('blocks deleting a category used by a note', async () => {
    await db.saveNote(makeNote({ categoryId: 'cat-buffet' }));
    expect(await db.deleteCategory('cat-buffet')).toEqual({ ok: false, reason: 'in_use' });
    expect((await db.getAllCategories()).some((c) => c.id === 'cat-buffet')).toBe(true);
  });

  it('deletes an unused category', async () => {
    expect(await db.deleteCategory('cat-buffet')).toEqual({ ok: true });
    expect((await db.getAllCategories()).some((c) => c.id === 'cat-buffet')).toBe(false);
  });

  it('blocks deleting a location used by a note', async () => {
    await db.saveNote(makeNote({ locationAlbumId: 'loc-tphcm' }));
    expect(await db.deleteLocationAlbum('loc-tphcm')).toEqual({ ok: false, reason: 'in_use' });
  });

  it('deletes an unused location', async () => {
    expect(await db.deleteLocationAlbum('loc-tphcm')).toEqual({ ok: true });
  });
});

describe('local image CRUD', () => {
  it('saves, reads by id and by noteId, and deletes', async () => {
    const image = makeLocalImage('note-1');
    await db.saveLocalImage(image);
    expect((await db.getLocalImage(image.id))?.fileName).toBe('a.jpg');
    expect(await db.getLocalImagesByNoteId('note-1')).toHaveLength(1);
    await db.deleteLocalImage(image.id);
    expect(await db.getLocalImage(image.id)).toBeUndefined();
  });
});

describe('clearAllLocalData', () => {
  it('clears every store and re-seeds defaults', async () => {
    await db.saveNote(makeNote());
    await db.saveLocalImage(makeLocalImage('n'));
    await db.clearAllLocalData();
    expect(await db.getAllNotes()).toHaveLength(0);
    expect(await db.getLocalImagesByNoteId('n')).toHaveLength(0);
    expect(await db.getAllCategories()).toHaveLength(DEFAULT_CATEGORIES.length);
    expect(await db.getAllLocationAlbums()).toHaveLength(DEFAULT_LOCATION_ALBUMS.length);
  });
});
