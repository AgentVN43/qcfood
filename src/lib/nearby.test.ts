import { describe, expect, it } from 'vitest';
import { distanceMetres, findNearby, formatDistance, SAME_PLACE_RADIUS_M } from './nearby';
import type { FoodNote } from '@/types';

const place = (id: string, lat: number | null, lng: number | null): FoodNote => ({
  id,
  mapsUrl: null,
  placeName: id,
  categoryId: 'c',
  locationAlbumId: 'd',
  status: 'not_visited',
  personalNote: '',
  revisitScore: null,
  images: [],
  mealTimes: [],
  tags: [],
  isPublic: true,
  lat,
  lng,
  createdAt: 0,
  updatedAt: 0,
});

/** Chợ Đà Lạt, give or take. */
const here = { lat: 11.9434, lng: 108.4378 };

describe('distanceMetres', () => {
  it('is zero for the same point', () => {
    expect(distanceMetres(here, here)).toBe(0);
  });

  it('matches a known north-south offset', () => {
    // 0.001° of latitude is ~111 m anywhere on earth.
    const d = distanceMetres(here, { lat: here.lat + 0.001, lng: here.lng });
    expect(d).toBeGreaterThan(105);
    expect(d).toBeLessThan(118);
  });

  it('shrinks east-west distances away from the equator', () => {
    // At 12°N a degree of longitude is ~98% of a degree of latitude.
    const ns = distanceMetres(here, { lat: here.lat + 0.01, lng: here.lng });
    const ew = distanceMetres(here, { lat: here.lat, lng: here.lng + 0.01 });
    expect(ew).toBeLessThan(ns);
    expect(ew / ns).toBeGreaterThan(0.95);
  });

  it('is symmetric', () => {
    const there = { lat: 12.0, lng: 108.5 };
    expect(distanceMetres(here, there)).toBeCloseTo(distanceMetres(there, here), 6);
  });
});

describe('findNearby', () => {
  it('returns places inside the radius, nearest first', () => {
    const far = place('far', here.lat + 0.0009, here.lng); // ~100 m
    const near = place('near', here.lat + 0.0002, here.lng); // ~22 m
    const hits = findNearby([far, near], here);
    expect(hits.map((h) => h.place.id)).toEqual(['near', 'far']);
  });

  it('leaves out places beyond the radius', () => {
    const away = place('away', here.lat + 0.01, here.lng); // ~1.1 km
    expect(findNearby([away], here)).toEqual([]);
  });

  it('skips places with no coordinates rather than guessing', () => {
    expect(findNearby([place('unknown', null, null)], here)).toEqual([]);
    expect(findNearby([place('half', 11.9434, null)], here)).toEqual([]);
  });

  it('caps the list so the prompt stays answerable', () => {
    const crowd = Array.from({ length: 9 }, (_, i) =>
      place(`p${i}`, here.lat + i * 0.00001, here.lng)
    );
    expect(findNearby(crowd, here)).toHaveLength(5);
    expect(findNearby(crowd, here, SAME_PLACE_RADIUS_M, 2)).toHaveLength(2);
  });

  it('reports the distance it measured', () => {
    const hits = findNearby([place('p', here.lat + 0.0002, here.lng)], here);
    expect(hits[0]?.metres).toBeGreaterThan(15);
    expect(hits[0]?.metres).toBeLessThan(30);
  });
});

describe('formatDistance', () => {
  it('uses metres up close', () => {
    expect(formatDistance(42.4)).toBe('cách 42 m');
  });

  it('switches to kilometres with a Vietnamese decimal comma', () => {
    expect(formatDistance(1234)).toBe('cách 1,2 km');
  });
});
