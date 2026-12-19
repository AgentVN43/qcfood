import { distanceKm } from '@/features/trips/utils/geoCluster';

/** What a photo told us about itself, after EXIF was read. */
export interface PhotoMeta {
  id: string;
  takenAt: number | null;
  lat: number | null;
  lng: number | null;
}

/** A candidate stop a photo could belong to. */
export interface MatchTarget {
  id: string;
  name: string;
  lat: number | null;
  lng: number | null;
}

export interface PhotoMatch {
  photoId: string;
  /** Null when nothing was close enough — the user picks by hand. */
  targetId: string | null;
  distanceM: number | null;
}

/** 150 m: close enough to be "at" a place in a Vietnamese city block. */
export const MATCH_RADIUS_M = 150;

/**
 * Matches each photo to the nearest stop within `radiusM`. A photo with no GPS
 * matches nothing: guessing from the time alone would attach someone's photo of
 * a sunset to whatever café happened to be on the plan.
 */
export function matchPhotosToPlaces(
  photos: readonly PhotoMeta[],
  targets: readonly MatchTarget[],
  radiusM: number = MATCH_RADIUS_M
): PhotoMatch[] {
  const located = targets.filter(
    (t): t is MatchTarget & { lat: number; lng: number } => t.lat != null && t.lng != null
  );

  return photos.map((photo) => {
    if (photo.lat == null || photo.lng == null || located.length === 0) {
      return { photoId: photo.id, targetId: null, distanceM: null };
    }
    let best: { id: string; metres: number } | null = null;
    for (const target of located) {
      const metres = distanceKm({ lat: photo.lat, lng: photo.lng }, target) * 1000;
      // Ties go to the first target in the given order, so the result is stable.
      if (!best || metres < best.metres) best = { id: target.id, metres };
    }
    if (!best || best.metres > radiusM) {
      return { photoId: photo.id, targetId: null, distanceM: best ? Math.round(best.metres) : null };
    }
    return { photoId: photo.id, targetId: best.id, distanceM: Math.round(best.metres) };
  });
}

export interface PhotoStop<T extends PhotoMeta> {
  /** Start of the stop, from the first photo's timestamp. */
  startedAt: number;
  photos: T[];
}

/** Default gap that separates two stops: 45 minutes of no photos. */
export const STOP_GAP_MS = 45 * 60 * 1000;

/**
 * Groups photos into "stops" by time: a gap longer than `gapMs` starts a new
 * one. This is what rebuilds a day when the photos have timestamps but no GPS —
 * the user then names each group in one tap instead of photo by photo.
 * Photos with no timestamp are returned as a trailing group of their own.
 */
export function groupPhotosByStop<T extends PhotoMeta>(
  photos: readonly T[],
  gapMs: number = STOP_GAP_MS
): PhotoStop<T>[] {
  const timed = photos
    .filter((p): p is T & { takenAt: number } => p.takenAt != null)
    .sort((a, b) => a.takenAt - b.takenAt);
  const undated = photos.filter((p) => p.takenAt == null);

  const stops: PhotoStop<T>[] = [];
  for (const photo of timed) {
    const current = stops[stops.length - 1];
    const last = current?.photos[current.photos.length - 1];
    if (current && last?.takenAt != null && photo.takenAt - last.takenAt <= gapMs) {
      current.photos.push(photo);
    } else {
      stops.push({ startedAt: photo.takenAt, photos: [photo] });
    }
  }

  if (undated.length > 0) stops.push({ startedAt: 0, photos: undated });
  return stops;
}

/**
 * Which day of the trip a photo belongs to, 1-based, or null when it falls
 * outside. Uses the device's own calendar day, which is what someone comparing
 * a photo to "day 2" means.
 */
export function dayNumberForPhoto(
  takenAt: number | null,
  startDate: string,
  endDate: string
): number | null {
  if (takenAt == null) return null;
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  const taken = new Date(takenAt);
  const takenDay = new Date(taken.getFullYear(), taken.getMonth(), taken.getDate());
  const dayMs = 24 * 60 * 60 * 1000;
  const diff = Math.round((takenDay.getTime() - start.getTime()) / dayMs);
  const span = Math.round((end.getTime() - start.getTime()) / dayMs);
  if (diff < 0 || diff > span) return null;
  return diff + 1;
}
