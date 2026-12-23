import { describe, expect, it } from 'vitest';
import type { FoodNote } from '@/types';
import { visitsOf } from './visited';

const place = (id: string, over: Partial<FoodNote> = {}): FoodNote => ({
  id,
  mapsUrl: null,
  placeName: id,
  categoryId: '',
  locationAlbumId: '',
  status: 'not_visited',
  personalNote: '',
  revisitScore: null,
  images: [],
  mealTimes: [],
  tags: [],
  ownerId: 'me',
  isPublic: false,
  createdAt: 0,
  updatedAt: 0,
  ...over,
});

describe('visitsOf', () => {
  it('counts a check-in and the owner switch as the same thing, latest first', () => {
    const visits = visitsOf(
      [place('switch', { status: 'visited' }), place('old'), place('new'), place('never')],
      [
        { placeId: 'old', createdAt: 100 },
        { placeId: 'new', createdAt: 200 },
      ],
      'me'
    );
    expect(visits.map((v) => [v.place.id, v.visitedAt])).toEqual([
      ['new', 200],
      ['old', 100],
      ['switch', null],
    ]);
  });

  it("does not take someone else's visit for mine", () => {
    const theirs = place('theirs', { ownerId: 'them', status: 'visited', isPublic: true });
    expect(visitsOf([theirs], [], 'me')).toEqual([]);
    expect(visitsOf([theirs], [], null)).toEqual([]);
  });

  it('lists a place once when both say it', () => {
    const both = place('both', { status: 'visited' });
    expect(visitsOf([both], [{ placeId: 'both', createdAt: 5 }], 'me')).toHaveLength(1);
  });
});
