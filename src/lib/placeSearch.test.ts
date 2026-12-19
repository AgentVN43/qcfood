import { describe, expect, it } from 'vitest';
import { effectiveScore, isWorthRevisiting, matchesQuery, normalize } from './placeSearch';
import type { FoodNote } from '@/types';

const place = (over: Partial<FoodNote> = {}): FoodNote => ({
  id: 'p1',
  mapsUrl: null,
  placeName: 'Bánh căn Nhà Chung',
  categoryId: 'c1',
  locationAlbumId: 'dalat',
  status: 'visited',
  personalNote: 'ghế xanh, ngồi vỉa hè',
  revisitScore: null,
  images: [],
  mealTimes: [],
  tags: [],
  isPublic: true,
  createdAt: 1,
  updatedAt: 1,
  ...over,
});

describe('normalize', () => {
  it('drops accents and case', () => {
    expect(normalize('Bánh Căn')).toBe('banh can');
    expect(normalize('ĐÀ LẠT')).toBe('da lat');
  });
});

describe('matchesQuery', () => {
  it('finds a place by its name, accents or not', () => {
    expect(matchesQuery(place(), 'bánh căn')).toBe(true);
    expect(matchesQuery(place(), 'banh can')).toBe(true);
    expect(matchesQuery(place(), 'BANH')).toBe(true);
  });

  it('finds a place by what the user wrote in the note', () => {
    expect(matchesQuery(place(), 'ghe xanh')).toBe(true);
  });

  it('finds a place by destination, category or tag', () => {
    const extras = { destinationName: 'Đà Lạt', categoryName: 'Quán cóc', tagNames: ['Bún bò'] };
    expect(matchesQuery(place(), 'da lat', extras)).toBe(true);
    expect(matchesQuery(place(), 'quan coc', extras)).toBe(true);
    expect(matchesQuery(place(), 'bun bo', extras)).toBe(true);
  });

  it('requires every word, across any field', () => {
    const extras = { destinationName: 'Đà Lạt' };
    expect(matchesQuery(place(), 'banh can da lat', extras)).toBe(true);
    expect(matchesQuery(place(), 'banh can nha trang', extras)).toBe(false);
  });

  it('matches everything for an empty query', () => {
    expect(matchesQuery(place(), '')).toBe(true);
    expect(matchesQuery(place(), '   ')).toBe(true);
  });
});

describe('effectiveScore', () => {
  it('prefers other people’s reviews once there are any', () => {
    expect(effectiveScore(place({ revisitScore: 30 }), { avg: 90, count: 4 })).toBe(90);
  });

  it('falls back to the owner’s own score', () => {
    expect(effectiveScore(place({ revisitScore: 70 }), { avg: 0, count: 0 })).toBe(70);
    expect(effectiveScore(place({ revisitScore: 70 }), undefined)).toBe(70);
  });

  it('has no score when nobody has rated anything', () => {
    expect(effectiveScore(place(), undefined)).toBeNull();
  });
});

describe('isWorthRevisiting', () => {
  it('passes 70 and above', () => {
    expect(isWorthRevisiting(place({ revisitScore: 70 }), undefined)).toBe(true);
    expect(isWorthRevisiting(place({ revisitScore: 100 }), undefined)).toBe(true);
  });

  it('rejects lower scores and unrated places', () => {
    expect(isWorthRevisiting(place({ revisitScore: 50 }), undefined)).toBe(false);
    expect(isWorthRevisiting(place(), undefined)).toBe(false);
  });

  it('judges by reviews when they exist', () => {
    expect(isWorthRevisiting(place({ revisitScore: 100 }), { avg: 40, count: 3 })).toBe(false);
    expect(isWorthRevisiting(place({ revisitScore: 0 }), { avg: 85, count: 3 })).toBe(true);
  });
});
