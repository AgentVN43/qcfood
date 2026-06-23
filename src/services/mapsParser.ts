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

/** Decodes a URI string repeatedly until stable (handles double-encoding). */
function fullyDecode(input: string): string {
  let current = input;
  for (let i = 0; i < 5; i++) {
    let next: string;
    try {
      next = decodeURIComponent(current);
    } catch {
      return current; // malformed % sequence — stop with what we have
    }
    if (next === current) break;
    current = next;
  }
  return current;
}

function inRange(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Extracts coordinates from anywhere in a Google Maps URL string, even when the
 * real URL is nested/encoded inside a `/sorry/...?continue=` interstitial.
 * Prefers the precise place pin `!3d<lat>!4d<lng>` over the viewport center
 * `@lat,lng`. Returns null when no valid pair is found.
 */
export function extractCoordinates(input: string): { lat: number; lng: number } | null {
  if (!input) return null;
  const decoded = fullyDecode(input);

  const pin = decoded.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (pin && pin[1] && pin[2]) {
    const lat = Number(pin[1]);
    const lng = Number(pin[2]);
    if (inRange(lat, lng)) return { lat, lng };
  }

  const at = decoded.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (at && at[1] && at[2]) {
    const lat = Number(at[1]);
    const lng = Number(at[2]);
    if (inRange(lat, lng)) return { lat, lng };
  }

  return null;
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
 * Extracts the `/place/<name>` segment from anywhere in a Maps URL (even nested
 * inside a `/sorry/...?continue=` interstitial). Returns the decoded name or null.
 */
export function extractPlaceName(input: string): string | null {
  if (!input) return null;
  const match = fullyDecode(input).match(/\/place\/([^/?#@]+)/);
  return match && match[1] ? decodePlaceName(match[1]) : null;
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

  // Decode fully first so we also match a maps URL nested inside a Google
  // `/sorry/...?continue=` captcha interstitial (path is `/sorry`, not `/maps`).
  const decodedFull = fullyDecode(url.toString());
  const isGoogleMaps =
    GOOGLE_MAPS_HOSTS.includes(host) && decodedFull.toLowerCase().includes('/maps');
  if (!isGoogleMaps) return { ...EMPTY };

  const placeName = extractPlaceName(decodedFull);
  // Scan the whole URL (prefers the place pin) rather than just the path.
  const coordinates = extractCoordinates(decodedFull);

  let placeId: string | null = null;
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
