import { describe, expect, it } from 'vitest';
import {
  wantedFirst,
  rankPlaces,
  splitByDestination,
  type Rating,
} from './placePicker';
import type { FoodNote, RevisitScore } from '@/types';

function place(
  id: string,
  over: Partial<FoodNote> = {}
): FoodNote {
  return {
    id,
    mapsUrl: null,
    placeName: id,
    categoryId: 'cat-quan-coc',
    locationAlbumId: 'da-lat',
    status: 'visited',
    personalNote: '',
    revisitScore: null,
    images: [],
    mealTimes: [],
    tags: [],
    isPublic: true,
    createdAt: 0,
    updatedAt: 0,
    ...over,
  };
}

const rated = (avg: number, count: number): Rating => ({ avg, count });

describe('rankPlaces', () => {
  it('puts the higher community score first', () => {
    const ranked = rankPlaces([place('a'), place('b')], { a: rated(50, 4), b: rated(90, 2) });
    expect(ranked.map((r) => r.place.id)).toEqual(['b', 'a']);
  });

  it('falls back to the owner score when nobody has reviewed yet', () => {
    const ranked = rankPlaces(
      [place('quen', { revisitScore: 30 as RevisitScore }), place('me', { revisitScore: 100 as RevisitScore })],
      {}
    );
    expect(ranked.map((r) => r.place.id)).toEqual(['me', 'quen']);
    expect(ranked[0]?.voters).toBe(0);
  });

  it('prefers the community score over the owner score for the same place', () => {
    const ranked = rankPlaces([place('a', { revisitScore: 100 as RevisitScore })], { a: rated(30, 5) });
    expect(ranked[0]?.score).toBe(30);
    expect(ranked[0]?.voters).toBe(5);
  });

  it('breaks a tie on how many people rated it', () => {
    const ranked = rankPlaces([place('ít'), place('nhiều')], {
      'ít': rated(70, 1),
      'nhiều': rated(70, 9),
    });
    expect(ranked.map((r) => r.place.id)).toEqual(['nhiều', 'ít']);
  });

  it('does not let one review outrank a better-liked place', () => {
    const ranked = rankPlaces([place('một-người'), place('nhiều-người')], {
      'một-người': rated(100, 1),
      'nhiều-người': rated(70, 20),
    });
    // Deliberate: the score leads. One voice is kept, not promoted.
    expect(ranked[0]?.place.id).toBe('một-người');
  });

  it('marks a place nobody has said anything about', () => {
    const [only] = rankPlaces([place('a')], {});
    expect(only?.unrated).toBe(true);
    expect(only?.score).toBe(0);
  });

  it('settles an equal score and voter count by name', () => {
    const ranked = rankPlaces([place('Bún bò'), place('An Nhiên')], {});
    expect(ranked.map((r) => r.place.placeName)).toEqual(['An Nhiên', 'Bún bò']);
  });

  it('keeps every place it was given', () => {
    const input = [place('a'), place('b'), place('c')];
    expect(rankPlaces(input, { b: rated(80, 2) })).toHaveLength(3);
  });
});

describe('splitByDestination', () => {
  it('separates here, unplaced and elsewhere', () => {
    const split = splitByDestination(
      [
        place('dl'),
        place('nt', { locationAlbumId: 'nha-trang' }),
        place('chưa', { locationAlbumId: '' }),
      ],
      'da-lat'
    );
    expect(split.here.map((p) => p.id)).toEqual(['dl']);
    expect(split.elsewhere.map((p) => p.id)).toEqual(['nt']);
    expect(split.unplaced.map((p) => p.id)).toEqual(['chưa']);
  });

  it('treats a place with no destination as unplaced, never as here', () => {
    const split = splitByDestination([place('x', { locationAlbumId: '' })], 'da-lat');
    expect(split.here).toEqual([]);
    expect(split.unplaced).toHaveLength(1);
  });

  it('counts everything as here when the trip has no destination', () => {
    const split = splitByDestination([place('a'), place('b', { locationAlbumId: 'nha-trang' })], null);
    expect(split.here).toHaveLength(2);
    expect(split.unplaced).toEqual([]);
  });

  it('does not fall back to everything when the destination has nothing', () => {
    const split = splitByDestination([place('nt', { locationAlbumId: 'nha-trang' })], 'da-lat');
    expect(split.here).toEqual([]);
    expect(split.elsewhere).toHaveLength(1);
  });
});

describe('wantedFirst', () => {
  it('moves wanted places up, keeps rank order and lists each place once', () => {
    const ranked = rankPlaces([place('a'), place('b'), place('c')], {
      a: { avg: 90, count: 1 },
      b: { avg: 60, count: 1 },
      c: { avg: 30, count: 1 },
    });
    const ids = wantedFirst(ranked, new Set(['c', 'b', 'gone'])).map((r) => r.place.id);
    expect(ids).toEqual(['b', 'c', 'a']);
  });
});
