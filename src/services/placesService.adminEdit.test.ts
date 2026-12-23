import { beforeEach, expect, it, vi } from 'vitest';
import type { FoodNote } from '@/types';
import { deleteNote, pushNote } from './placesService';

const notes = vi.hoisted(() => ({ write: vi.fn() }));
const { cloud } = vi.hoisted(() => ({
  cloud: { update: vi.fn(), upsert: vi.fn(), matched: [{ id: 'p' }] as { id: string }[] },
}));

vi.mock('@/db/database', () => ({ saveNote: vi.fn(), deleteNote: vi.fn() }));
vi.mock('./placeNotesService', () => ({ writeNotes: notes.write, readNotes: vi.fn() }));
vi.mock('./supabase', () => ({
  isSupabaseConfigured: () => true,
  getSupabase: () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'admin' } } } }) },
    from: () => {
      const changed = { eq: () => ({ select: async () => ({ data: cloud.matched, error: null }) }) };
      return {
        upsert: async (row: unknown) => {
          cloud.upsert(row);
          return { error: null };
        },
        update: (row: unknown) => {
          cloud.update(row);
          return changed;
        },
        delete: () => changed,
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: 'p' }, error: null }) }) }),
      };
    },
  }),
}));

const place = (ownerId: string) =>
  ({ id: 'p', ownerId, placeName: 'Tên đúng', personalNote: '', images: [], tags: [] }) as unknown as FoodNote;

beforeEach(() => {
  vi.clearAllMocks();
  cloud.matched = [{ id: 'p' }];
});

it("an admin's fix leaves the owner and their personal fields out", async () => {
  await pushNote(place('first'));
  expect(cloud.upsert).not.toHaveBeenCalled();
  expect(notes.write).not.toHaveBeenCalled();
  const sent = cloud.update.mock.calls[0]![0] as Record<string, unknown>;
  expect(sent['place_name']).toBe('Tên đúng');
  for (const column of ['owner_id', 'personal_note', 'status', 'revisit_score', 'is_public']) {
    expect(sent).not.toHaveProperty(column);
  }
});

it('still writes the whole row for a place you added', async () => {
  await pushNote(place('admin'));
  expect(cloud.upsert).toHaveBeenCalledWith(expect.objectContaining({ owner_id: 'admin' }));
  // The row is readable by everyone once public, so the note never goes on it.
  expect(cloud.upsert.mock.calls[0]![0]).not.toHaveProperty('personal_note');
  expect(notes.write).toHaveBeenCalledOnce();
});

it('says so when the database refuses, instead of looking saved', async () => {
  cloud.matched = [];
  await expect(pushNote(place('first'))).rejects.toThrow('quyền sửa');
  await expect(deleteNote('p')).rejects.toThrow('quyền xoá');
});
