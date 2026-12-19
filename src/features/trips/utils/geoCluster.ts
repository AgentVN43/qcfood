/**
 * Geographic clustering for the Auto-Route board: group the places someone
 * picked by how close they are, so a day isn't spent crossing town twice.
 *
 * Deliberately not k-means — single-link clustering on a distance threshold
 * matches what people mean by "these are in the same area", needs no guess at
 * the number of groups, and is deterministic, so the same input always suggests
 * the same plan.
 */

export interface GeoPoint {
  id: string;
  lat: number;
  lng: number;
}

export interface Cluster<T extends GeoPoint> {
  items: T[];
  /** Mean position, for the map marker and for ordering clusters. */
  center: { lat: number; lng: number };
}

const EARTH_RADIUS_KM = 6371;

const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance in kilometres. */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.sin(dLng / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  // asin form: stable for the very short distances we deal with in one city.
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Single-link clustering: two places are in the same group when a chain of
 * hops no longer than `thresholdKm` connects them. Order of the input doesn't
 * change the result, and items are returned in their original order.
 */
export function clusterByDistance<T extends GeoPoint>(
  points: readonly T[],
  thresholdKm = 2
): Cluster<T>[] {
  if (points.length === 0) return [];

  // Union-find over the index space.
  const parent = points.map((_, i) => i);
  const find = (i: number): number => {
    let root = i;
    while (parent[root] !== root) root = parent[root]!;
    // Path compression, so repeated lookups stay flat.
    let walk = i;
    while (parent[walk] !== root) {
      const next = parent[walk]!;
      parent[walk] = root;
      walk = next;
    }
    return root;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb);
  };

  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if (distanceKm(points[i]!, points[j]!) <= thresholdKm) union(i, j);
    }
  }

  const groups = new Map<number, T[]>();
  for (let i = 0; i < points.length; i++) {
    const root = find(i);
    const list = groups.get(root) ?? [];
    list.push(points[i]!);
    groups.set(root, list);
  }

  return [...groups.entries()]
    // Smallest root index first = the order the places were given in.
    .sort((a, b) => a[0] - b[0])
    .map(([, items]) => ({ items, center: centroid(items) }));
}

/** Mean latitude and longitude of a group. */
export function centroid(points: readonly GeoPoint[]): { lat: number; lng: number } {
  if (points.length === 0) return { lat: 0, lng: 0 };
  let lat = 0;
  let lng = 0;
  for (const p of points) {
    lat += p.lat;
    lng += p.lng;
  }
  return { lat: lat / points.length, lng: lng / points.length };
}

export interface DaySuggestion<T extends GeoPoint> {
  dayNumber: number;
  items: T[];
}

/**
 * Spreads clusters over the days of the trip: nearby places land on the same
 * day, and a cluster bigger than `maxPerDay` is split so no day is overloaded.
 * Days are filled in order, and when there are more clusters than days the
 * leftovers go to the day that has the fewest places so far.
 */
export function suggestDays<T extends GeoPoint>(
  points: readonly T[],
  dayCount: number,
  options: { thresholdKm?: number; maxPerDay?: number } = {}
): DaySuggestion<T>[] {
  const days = Math.max(1, Math.floor(dayCount));
  const maxPerDay = Math.max(1, options.maxPerDay ?? 4);
  const buckets: T[][] = Array.from({ length: days }, () => []);
  if (points.length === 0) return buckets.map((items, i) => ({ dayNumber: i + 1, items }));

  // Big clusters become several chunks so one day doesn't swallow everything.
  const chunks: T[][] = [];
  for (const cluster of clusterByDistance(points, options.thresholdKm ?? 2)) {
    for (let i = 0; i < cluster.items.length; i += maxPerDay) {
      chunks.push(cluster.items.slice(i, i + maxPerDay));
    }
  }
  // Largest chunk first: a tight group of four should claim a whole day before
  // the singles get spread around.
  chunks.sort((a, b) => b.length - a.length);

  for (const chunk of chunks) {
    let target = 0;
    for (let i = 1; i < buckets.length; i++) {
      if (buckets[i]!.length < buckets[target]!.length) target = i;
    }
    buckets[target]!.push(...chunk);
  }

  return buckets.map((items, i) => ({ dayNumber: i + 1, items }));
}
