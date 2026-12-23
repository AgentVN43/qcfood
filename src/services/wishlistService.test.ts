import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMyWishlistIds, isWanted, removeFromWishlist } from './wishlistService';

const { rows, state } = vi.hoisted(() => ({
  rows: {} as Record<string, string[]>,
  state: { failing: '' },
}));

vi.mock('./supabase', () => ({
  getAuthContext: async () => ({
    userId: 'me',
    client: {
      from: (table: string) => ({
        select: () => ({
          eq: async () =>
            state.failing === table
              ? { data: null, error: { message: 'hỏng' } }
              : { data: (rows[table] ?? []).map((place_id) => ({ place_id })), error: null },
        }),
        delete: () => ({
          match: async ({ place_id }: { place_id: string }) => {
            rows[table] = (rows[table] ?? []).filter((p) => p !== place_id);
            return { error: null };
          },
        }),
      }),
    },
  }),
}));

beforeEach(() => {
  rows['wishlist'] = ['a', 'both'];
  rows['favorites'] = ['b', 'both'];
  state.failing = '';
});

describe('wishlistService', () => {
  it('keeps places saved with the old heart', async () => {
    expect([...(await getMyWishlistIds())].sort()).toEqual(['a', 'b', 'both']);
    expect(await isWanted('b')).toBe(true);
    expect(await isWanted('c')).toBe(false);
  });

  it('un-saves from both lists, so a place cannot come back', async () => {
    await removeFromWishlist('both');
    expect(await isWanted('both')).toBe(false);
  });

  it('reports a failed read instead of showing half the list', async () => {
    state.failing = 'favorites';
    await expect(getMyWishlistIds()).rejects.toThrow('hỏng');
  });
});
