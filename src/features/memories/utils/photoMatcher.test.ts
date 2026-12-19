import { describe, expect, it } from 'vitest';
import {
  dayNumberForPhoto,
  groupPhotosByStop,
  matchPhotosToPlaces,
  MATCH_RADIUS_M,
} from './photoMatcher';

const PLACE = { id: 'p1', name: 'Bánh căn', lat: 11.9404, lng: 108.4404 };
const FAR_PLACE = { id: 'p2', name: 'Trại Mát', lat: 11.9173, lng: 108.4979 };

/** Moves a point north by roughly the given metres. */
const north = (lat: number, metres: number) => lat + metres / 111_320;

describe('matchPhotosToPlaces', () => {
  it('matches a photo taken at a place', () => {
    const [match] = matchPhotosToPlaces(
      [{ id: 'a', takenAt: 1, lat: north(PLACE.lat, 40), lng: PLACE.lng }],
      [PLACE, FAR_PLACE]
    );
    expect(match!.targetId).toBe('p1');
    expect(match!.distanceM).toBeGreaterThan(30);
    expect(match!.distanceM).toBeLessThan(50);
  });

  it('leaves a photo unmatched when nothing is within the radius', () => {
    const [match] = matchPhotosToPlaces(
      [{ id: 'a', takenAt: 1, lat: north(PLACE.lat, 400), lng: PLACE.lng }],
      [PLACE]
    );
    expect(match!.targetId).toBeNull();
    // The distance is still reported, so the UI can say how far off it was.
    expect(match!.distanceM).toBeGreaterThan(MATCH_RADIUS_M);
  });

  it('picks the nearer of two candidates', () => {
    const near = { id: 'near', name: 'Gần', lat: north(PLACE.lat, 20), lng: PLACE.lng };
    const [match] = matchPhotosToPlaces(
      [{ id: 'a', takenAt: 1, lat: PLACE.lat, lng: PLACE.lng }],
      [PLACE, near]
    );
    expect(match!.targetId).toBe('p1');
  });

  it('never guesses for a photo with no GPS', () => {
    const [match] = matchPhotosToPlaces([{ id: 'a', takenAt: 1, lat: null, lng: null }], [PLACE]);
    expect(match!.targetId).toBeNull();
    expect(match!.distanceM).toBeNull();
  });

  it('copes with stops that have no coordinates', () => {
    const [match] = matchPhotosToPlaces(
      [{ id: 'a', takenAt: 1, lat: PLACE.lat, lng: PLACE.lng }],
      [{ id: 'x', name: 'Không toạ độ', lat: null, lng: null }]
    );
    expect(match!.targetId).toBeNull();
  });

  it('returns one result per photo, in order', () => {
    const photos = [
      { id: 'a', takenAt: 1, lat: PLACE.lat, lng: PLACE.lng },
      { id: 'b', takenAt: 2, lat: null, lng: null },
      { id: 'c', takenAt: 3, lat: FAR_PLACE.lat, lng: FAR_PLACE.lng },
    ];
    expect(matchPhotosToPlaces(photos, [PLACE, FAR_PLACE]).map((m) => m.photoId)).toEqual([
      'a',
      'b',
      'c',
    ]);
  });
});

describe('groupPhotosByStop', () => {
  const at = (id: string, minutes: number) => ({
    id,
    takenAt: new Date('2026-01-09T08:00:00Z').getTime() + minutes * 60_000,
    lat: null,
    lng: null,
  });

  it('splits on a long gap and keeps bursts together', () => {
    const stops = groupPhotosByStop([at('a', 0), at('b', 5), at('c', 90), at('d', 95)]);
    expect(stops).toHaveLength(2);
    expect(stops[0]!.photos.map((p) => p.id)).toEqual(['a', 'b']);
    expect(stops[1]!.photos.map((p) => p.id)).toEqual(['c', 'd']);
  });

  it('sorts photos chronologically whatever order they arrive in', () => {
    const stops = groupPhotosByStop([at('late', 10), at('early', 0)]);
    expect(stops[0]!.photos.map((p) => p.id)).toEqual(['early', 'late']);
  });

  it('chains photos that keep coming inside the gap', () => {
    // 40 minutes apart each: one long stop, not three.
    const stops = groupPhotosByStop([at('a', 0), at('b', 40), at('c', 80)]);
    expect(stops).toHaveLength(1);
    expect(stops[0]!.photos).toHaveLength(3);
  });

  it('puts undated photos in a group of their own at the end', () => {
    const stops = groupPhotosByStop([
      at('a', 0),
      { id: 'no-date', takenAt: null, lat: null, lng: null },
    ]);
    expect(stops).toHaveLength(2);
    expect(stops[1]!.photos.map((p) => p.id)).toEqual(['no-date']);
  });

  it('returns nothing for no photos', () => {
    expect(groupPhotosByStop([])).toEqual([]);
  });
});

describe('dayNumberForPhoto', () => {
  const day = (iso: string) => new Date(iso).getTime();

  it('numbers the days of the trip from one', () => {
    expect(dayNumberForPhoto(day('2026-01-09T10:00:00'), '2026-01-09', '2026-01-11')).toBe(1);
    expect(dayNumberForPhoto(day('2026-01-10T23:30:00'), '2026-01-09', '2026-01-11')).toBe(2);
    expect(dayNumberForPhoto(day('2026-01-11T00:10:00'), '2026-01-09', '2026-01-11')).toBe(3);
  });

  it('rejects a photo from outside the trip', () => {
    expect(dayNumberForPhoto(day('2026-01-08T23:00:00'), '2026-01-09', '2026-01-11')).toBeNull();
    expect(dayNumberForPhoto(day('2026-01-12T00:01:00'), '2026-01-09', '2026-01-11')).toBeNull();
  });

  it('has no answer without a timestamp or with a broken range', () => {
    expect(dayNumberForPhoto(null, '2026-01-09', '2026-01-11')).toBeNull();
    expect(dayNumberForPhoto(day('2026-01-09T10:00:00'), 'x', 'y')).toBeNull();
  });
});
