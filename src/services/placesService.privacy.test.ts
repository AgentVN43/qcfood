import { expect, it, vi } from 'vitest';
import { getVisiblePlaces } from './placesService';

const row = (id: string, owner_id: string) => ({
  id,
  owner_id,
  place_name: id,
  personal_note: `ghi chú ${id}`,
  images: [],
  is_public: true,
  created_at: 0,
  updated_at: 0,
});

vi.mock('./supabase', () => ({
  isSupabaseConfigured: () => true,
  getSupabase: () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'me' } } } }) },
    from: () => ({
      select: () => ({
        order: async () => ({ data: [row('mine', 'me'), row('theirs', 'them')], error: null }),
      }),
    }),
  }),
}));

it("keeps a personal note to the person who wrote it, on a place everyone shares", async () => {
  const notes = (await getVisiblePlaces()).map((p) => [p.id, p.personalNote]);
  expect(notes).toEqual([
    ['mine', 'ghi chú mine'],
    ['theirs', ''],
  ]);
});
