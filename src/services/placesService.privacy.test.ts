import { beforeEach, expect, it, vi } from 'vitest';
import { getVisiblePlaces } from './placesService';

type NotesReply = {
  data: { place_id: string; note: string }[] | null;
  error: { code: string; message: string } | null;
};
const state = vi.hoisted(() => ({
  notes: { data: [], error: null } as NotesReply,
  filter: '',
}));

const row = (id: string, owner_id: string) => ({
  id,
  owner_id,
  place_name: id,
  personal_note: `cột cũ ${id}`,
  images: [],
  is_public: true,
  created_at: 0,
  updated_at: 0,
});

vi.mock('./supabase', () => ({
  isSupabaseConfigured: () => true,
  getSupabase: () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'me' } } } }) },
    from: (table: string) => ({
      select: () =>
        table === 'place_notes'
          ? { eq: async () => state.notes }
          : {
              or: (filter: string) => {
                state.filter = filter;
                return {
                  order: async () => ({
                    data: [row('mine', 'me'), row('theirs', 'them')],
                    error: null,
                  }),
                };
              },
            },
    }),
  }),
}));

const read = async () => (await getVisiblePlaces()).map((p) => [p.id, p.personalNote]);

beforeEach(() => {
  state.notes = { data: [], error: null };
});

it('shows my own note on any place, never the one on the shared row', async () => {
  state.notes = { data: [{ place_id: 'theirs', note: 'của tôi' }], error: null };
  expect(await read()).toEqual([
    ['mine', ''],
    ['theirs', 'của tôi'],
  ]);
});

it("falls back to the adder's column until the migration has run", async () => {
  state.notes = { data: null, error: { code: 'PGRST205', message: 'no table' } };
  expect(await read()).toEqual([
    ['mine', 'cột cũ mine'],
    ['theirs', ''],
  ]);
});

it('fails loudly otherwise: a blank read would be saved back as a deletion', async () => {
  state.notes = { data: null, error: { code: '500', message: 'hỏng' } };
  await expect(getVisiblePlaces()).rejects.toThrow('hỏng');
});

it("leaves a trip-mate's private place out of the directory, though RLS lets it through", async () => {
  await read();
  expect(state.filter).toBe('is_public.eq.true,owner_id.eq.me');
});
