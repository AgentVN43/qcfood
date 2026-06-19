export interface ParsedMapsUrl {
  placeName: string | null;
  coordinates: { lat: number; lng: number } | null;
  placeId: string | null;
  normalizedUrl: string | null;
}

const EMPTY: ParsedMapsUrl = {
  placeName: null,
  coordinates: null,
  placeId: null,
  normalizedUrl: null,
};

const GOOGLE_MAPS_HOSTS = [
  'google.com',
  'www.google.com',
  'maps.google.com',
  'www.google.com.vn',
  'google.com.vn',
];

const SHORT_URL_HOSTS = ['maps.app.goo.gl', 'goo.gl', 'g.co'];

function toUrl(input: string): URL | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed);
  } catch {
    try {
      return new URL(`https://${trimmed}`);
    } catch {
      return null;
    }
  }
}

function decodePlaceName(raw: string): string | null {
  try {
    const decoded = decodeURIComponent(raw.replace(/\+/g, ' ')).trim();
    return decoded.length > 0 ? decoded : null;
  } catch {
    return null;
  }
}

/**
 * Parses a Google Maps URL without any network request.
 * Short URLs (maps.app.goo.gl, goo.gl, g.co) are preserved as-is via
 * `normalizedUrl` with every other field `null`.
 */
export function parseGoogleMapsUrl(input: string): ParsedMapsUrl {
  const url = toUrl(input);
  if (!url) return { ...EMPTY };

  const host = url.hostname.toLowerCase();

  if (SHORT_URL_HOSTS.includes(host)) {
    return { ...EMPTY, normalizedUrl: url.toString() };
  }

  const isGoogleMaps =
    GOOGLE_MAPS_HOSTS.includes(host) && url.pathname.toLowerCase().includes('/maps');
  if (!isGoogleMaps) return { ...EMPTY };

  const path = url.pathname;

  let placeName: string | null = null;
  const placeMatch = path.match(/\/place\/([^/]+)/);
  if (placeMatch && placeMatch[1]) {
    placeName = decodePlaceName(placeMatch[1]);
  }

  let coordinates: { lat: number; lng: number } | null = null;
  const coordMatch = decodeURIComponent(path).match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (coordMatch && coordMatch[1] && coordMatch[2]) {
    const lat = Number(coordMatch[1]);
    const lng = Number(coordMatch[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      coordinates = { lat, lng };
    }
  }

  let placeId: string | null = null;
  const decodedFull = decodeURIComponent(url.toString());
  const placeIdMatch = decodedFull.match(/!1s([^!]+)/);
  if (placeIdMatch && placeIdMatch[1]) {
    placeId = placeIdMatch[1];
  }

  return { placeName, coordinates, placeId, normalizedUrl: url.toString() };
}

/** Returns the first http(s) URL contained in free text, or null. */
export function extractFirstUrl(text: string): string | null {
  const match = text.match(/https?:\/\/\S+/);
  return match ? match[0] : null;
}

/** True if the input is a Google Maps short link (needs server-side resolving). */
export function isShortMapsUrl(input: string): boolean {
  const url = toUrl(input);
  if (!url) return false;
  return SHORT_URL_HOSTS.includes(url.hostname.toLowerCase());
}

/** True if the input looks like a Google Maps URL (long or short form). */
export function isGoogleMapsUrl(input: string): boolean {
  const url = toUrl(input);
  if (!url) return false;
  const host = url.hostname.toLowerCase();
  if (SHORT_URL_HOSTS.includes(host)) return true;
  return GOOGLE_MAPS_HOSTS.includes(host) && url.pathname.toLowerCase().includes('/maps');
}
