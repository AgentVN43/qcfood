import type { FoodNote } from '@/types';

export interface Coords {
  lat: number;
  lng: number;
}

export interface NearbyPlace {
  place: FoodNote;
  /** Straight-line distance from the reference point, in metres. */
  metres: number;
}

/**
 * How close two records must be before we suspect they are the same venue.
 *
 * 120 m is wider than it sounds: a phone fix is routinely 10-40 m off, and two
 * people standing in the same doorway can report points 60 m apart. Narrower
 * than this and the check stops catching the duplicates it exists to catch.
 */
export const SAME_PLACE_RADIUS_M = 120;

const EARTH_RADIUS_M = 6_371_000;

const toRad = (deg: number) => (deg * Math.PI) / 180;

/**
 * Great-circle distance in metres (haversine).
 *
 * Haversine rather than a flat-earth approximation: it costs a few trig calls
 * on a list we already hold in memory, and it is correct at any latitude, so
 * there is no caveat to remember later.
 */
export function distanceMetres(a: Coords, b: Coords): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.sin(dLng / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Places within `radius` of a point, nearest first.
 *
 * This is the whole duplicate defence: almost nobody creates a second record on
 * purpose, they create one because they could not find the record that already
 * existed. Asking "are you at one of these?" at the moment the coordinates
 * arrive catches that, and it catches it before a row is written, which no
 * amount of reviewing afterwards can do as cheaply.
 *
 * Places with no coordinates are skipped rather than treated as far away: we
 * know nothing about where they are, and saying "not nearby" would be a claim
 * the data does not support.
 */
export function findNearby(
  places: readonly FoodNote[],
  point: Coords,
  radius: number = SAME_PLACE_RADIUS_M,
  limit = 5
): NearbyPlace[] {
  const hits: NearbyPlace[] = [];
  for (const place of places) {
    if (place.lat == null || place.lng == null) continue;
    const metres = distanceMetres(point, { lat: place.lat, lng: place.lng });
    if (metres <= radius) hits.push({ place, metres });
  }
  return hits.sort((a, b) => a.metres - b.metres).slice(0, limit);
}

/** "cách 40 m" / "cách 1,2 km" — for the line under a suggested match. */
export function formatDistance(metres: number): string {
  if (metres < 1000) return `cách ${Math.round(metres)} m`;
  return `cách ${(metres / 1000).toFixed(1).replace('.', ',')} km`;
}
