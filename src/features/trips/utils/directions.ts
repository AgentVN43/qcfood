/**
 * One-tap directions. Builds Google Maps URLs instead of calling an API: no
 * key, no quota, and the link opens the app the person already has installed.
 */

export interface LatLng {
  lat: number;
  lng: number;
}

function isValid(p: LatLng | null | undefined): p is LatLng {
  return (
    !!p &&
    Number.isFinite(p.lat) &&
    Number.isFinite(p.lng) &&
    p.lat >= -90 &&
    p.lat <= 90 &&
    p.lng >= -180 &&
    p.lng <= 180
  );
}

const coord = (p: LatLng) => `${p.lat},${p.lng}`;

/**
 * The Google Maps page for one place, which is what "mở Google Maps" means:
 * look at the place. Directions are a different button, and a coordinate
 * `dir/` link opens turn-by-turn navigation instead of the place.
 */
export function placeUrl(point: LatLng): string | null {
  if (!isValid(point)) return null;
  const params = new URLSearchParams({ api: '1', query: coord(point) });
  return `https://www.google.com/maps/search/?${params.toString()}`;
}

/**
 * The best link to open a place with.
 *
 * The link saved on the place itself wins: it is the one a person pasted from
 * Google Maps, so it carries the real listing — name, photos, reviews, opening
 * hours. Coordinates only ever produce a pin on a map, which is why the
 * itinerary used to open a bare dot instead of the quán.
 */
export function openMapsUrl(
  savedLink: string | null | undefined,
  pastedLink: string | null | undefined,
  point: LatLng | null | undefined
): string | null {
  // Typed by people and shown to others, so only a web link may become an href:
  // `javascript:` in a saved link would run in the reader's session.
  for (const link of [savedLink, pastedLink]) {
    const url = link?.trim();
    if (url && /^https?:\/\//i.test(url)) return url;
  }
  return point ? placeUrl(point) : null;
}

/**
 * Directions to one place. With no origin Google uses the device's location,
 * which is what someone standing on the street wants.
 */
export function directionsUrl(destination: LatLng, origin?: LatLng | null): string | null {
  if (!isValid(destination)) return null;
  const params = new URLSearchParams({
    api: '1',
    destination: coord(destination),
    travelmode: 'driving',
  });
  if (isValid(origin)) params.set('origin', coord(origin));
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/**
 * A whole day as one route: first stop is the origin, last is the destination
 * and everything between becomes a waypoint. Google caps waypoints on the free
 * URL API, so stops beyond the cap are dropped rather than silently mangling
 * the route — the caller can tell the user.
 */
export const MAX_WAYPOINTS = 9;

export function dayRouteUrl(stops: readonly (LatLng | null | undefined)[]): {
  url: string | null;
  droppedStops: number;
} {
  const points = stops.filter(isValid);
  if (points.length === 0) return { url: null, droppedStops: 0 };
  if (points.length === 1) return { url: directionsUrl(points[0]!), droppedStops: 0 };

  const origin = points[0]!;
  const destination = points[points.length - 1]!;
  const middle = points.slice(1, -1);
  const kept = middle.slice(0, MAX_WAYPOINTS);

  const params = new URLSearchParams({
    api: '1',
    origin: coord(origin),
    destination: coord(destination),
    travelmode: 'driving',
  });
  if (kept.length > 0) params.set('waypoints', kept.map(coord).join('|'));

  return { url: `https://www.google.com/maps/dir/?${params.toString()}`, droppedStops: middle.length - kept.length };
}

/** Straight-line distance of a route, in km — a rough "how far today" number. */
export function routeLengthKm(
  stops: readonly (LatLng | null | undefined)[],
  distance: (a: LatLng, b: LatLng) => number
): number {
  const points = stops.filter(isValid);
  let total = 0;
  for (let i = 1; i < points.length; i++) total += distance(points[i - 1]!, points[i]!);
  return total;
}
